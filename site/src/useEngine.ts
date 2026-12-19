import { encodeWav } from "murmur-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import { player } from "./audio/player.ts";
import type {
	Measurements,
	RenderRequest,
	RenderResponse,
	SoundSummary,
} from "./audio/protocol.ts";
import { setParamInCode } from "./code/params.ts";
import { type SoundEntry, sounds } from "./sounds.ts";

/** soundscapes first render a short loop so edits are heard quickly, then the full loop */
const PREVIEW_LOOP_SECONDS = 3;
const FULL_LOOP_SECONDS = 16;
/** controls re-render almost at once; typing waits so half-written code isn't compiled */
const CONTROL_DELAY_MS = 40;
const TYPING_DELAY_MS = 300;

interface Rendered {
	left: Float32Array;
	right: Float32Array;
	sampleRate: number;
	loop: boolean;
}

type Job = Omit<RenderRequest, "type" | "id">;

/**
 * The page's state: the code (the single source of truth), what it renders to,
 * and playback. Controls edit the code; any code change re-renders in a worker.
 *
 * Only one render runs at a time. Changes made meanwhile collapse into the
 * newest one, so a slow render never builds a backlog of stale work.
 */
export function useEngine() {
	const [sound, setSound] = useState<SoundEntry>(sounds[0]);
	const [code, setCode] = useState(sounds[0].code);
	const [mute, setMute] = useState<string[]>([]);
	const [summary, setSummary] = useState<SoundSummary | null>(null);
	const [measurements, setMeasurements] = useState<Measurements | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [rendering, setRendering] = useState(false);
	const [renderMs, setRenderMs] = useState<number | null>(null);
	const [playing, setPlaying] = useState(false);
	const [unlocked, setUnlocked] = useState(false);
	const [volume, setVolumeState] = useState(player.volume);

	const worker = useRef<Worker | null>(null);
	const nextId = useRef(0);
	// the newest version of the sound; results for anything older are thrown away
	const wanted = useRef(0);
	const busy = useRef(false);
	const queued = useRef<{ id: number; job: Job } | null>(null);
	const rendered = useRef<Rendered | null>(null);
	// play the next result: set by edits, cleared once played
	const playNext = useRef(false);
	const wantLoop = useRef(true);
	const delay = useRef(0);

	const start = useCallback((audio: Rendered, fade?: number) => {
		player.play(audio.left, audio.right, audio.sampleRate, audio.loop, fade);
		setPlaying(true);
	}, []);

	const send = useCallback((id: number, job: Job) => {
		if (busy.current) {
			queued.current = { id, job };
			return;
		}
		busy.current = true;
		const request: RenderRequest = { type: "render", id, ...job };
		worker.current?.postMessage(request);
	}, []);

	useEffect(() => {
		const w = new Worker(new URL("./audio/worker.ts", import.meta.url), { type: "module" });
		worker.current = w;
		w.onmessage = (event: MessageEvent<RenderResponse>) => {
			busy.current = false;
			const response = event.data;
			const next = queued.current;
			queued.current = null;
			const current = response.id === wanted.current;

			if (current && response.type === "error") {
				setRendering(false);
				setError(response.message);
			} else if (current && response.type === "result") {
				setError(null);
				setSummary(response.summary);
				setMeasurements(response.measurements);
				setRenderMs(response.renderMs);
				const audio = {
					left: response.left,
					right: response.right,
					sampleRate: response.sampleRate,
					loop: response.loop,
				};
				const upgrade = response.preview;
				rendered.current = audio;
				if (player.unlocked) {
					if (audio.loop ? wantLoop.current : playNext.current) {
						// an upgrade from preview to full loop blends in slowly; edits answer quickly
						start(audio, upgrade ? 0.4 : 0.12);
					}
					playNext.current = false;
				}
				if (response.preview && !next) {
					// nothing newer is waiting: replace the short preview with the full loop
					send(response.id, {
						code: response.code,
						mute: response.mute,
						loopSeconds: FULL_LOOP_SECONDS,
						preview: false,
					});
					return;
				}
				setRendering(false);
			}
			if (next) send(next.id, next.job);
		};
		return () => w.terminate();
	}, [send, start]);

	// any change to the code or the muted layers renders again
	useEffect(() => {
		const id = ++nextId.current;
		wanted.current = id;
		setRendering(true);
		const timer = setTimeout(() => {
			send(id, { code, mute, loopSeconds: PREVIEW_LOOP_SECONDS, preview: true });
		}, delay.current);
		return () => clearTimeout(timer);
	}, [code, mute, send]);

	// one-shots end by themselves; keep the play state honest
	useEffect(() => {
		if (!playing) return;
		const timer = setInterval(() => {
			if (!player.playing) setPlaying(false);
		}, 150);
		return () => clearInterval(timer);
	}, [playing]);

	const unlock = useCallback(async () => {
		await player.unlock();
		setUnlocked(true);
	}, []);

	const play = useCallback(async () => {
		await unlock();
		wantLoop.current = true;
		if (rendered.current) start(rendered.current);
		else playNext.current = true;
	}, [unlock, start]);

	const stop = useCallback(() => {
		wantLoop.current = false;
		playNext.current = false;
		player.stop();
		setPlaying(false);
	}, []);

	const choose = useCallback((entry: SoundEntry) => {
		player.stop();
		setPlaying(false);
		setSound(entry);
		delay.current = 0;
		setCode(entry.code);
		setMute([]);
		setSummary(null);
		rendered.current = null;
		wantLoop.current = true;
		playNext.current = player.unlocked;
	}, []);

	/** typed edits play the result once it's ready */
	const edit = useCallback((next: string) => {
		playNext.current = true;
		delay.current = TYPING_DELAY_MS;
		setCode(next);
	}, []);

	const setParam = useCallback((name: string, raw: number) => {
		playNext.current = true;
		delay.current = CONTROL_DELAY_MS;
		setCode((current) => setParamInCode(current, name, raw));
	}, []);

	const toggleLayer = useCallback((layer: string) => {
		playNext.current = true;
		delay.current = CONTROL_DELAY_MS;
		setMute((current) =>
			current.includes(layer) ? current.filter((l) => l !== layer) : [...current, layer],
		);
	}, []);

	/** save what's playing as a 24-bit WAV, exactly as the CLI would write it */
	const download = useCallback(() => {
		const audio = rendered.current;
		if (!audio) return;
		const bytes = encodeWav(
			{
				left: audio.left,
				right: audio.right,
				frames: audio.left.length,
				sampleRate: audio.sampleRate,
			},
			24,
		);
		const url = URL.createObjectURL(
			new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "audio/wav" }),
		);
		const link = document.createElement("a");
		link.href = url;
		link.download = `${summary?.name ?? sound.id}${audio.loop ? "-loop" : ""}.wav`;
		link.click();
		URL.revokeObjectURL(url);
	}, [summary, sound]);

	const setVolume = useCallback((value: number) => {
		player.setVolume(value);
		setVolumeState(value);
	}, []);

	const reset = useCallback(() => {
		playNext.current = true;
		delay.current = 0;
		setCode(sound.code);
		setMute([]);
	}, [sound]);

	return {
		sound,
		code,
		mute,
		summary,
		measurements,
		error,
		rendering,
		renderMs,
		playing,
		unlocked,
		choose,
		edit,
		setParam,
		toggleLayer,
		reset,
		download,
		volume,
		setVolume,
		play,
		stop,
		unlock,
		edited: code !== sound.code || mute.length > 0,
	};
}

export type Engine = ReturnType<typeof useEngine>;
