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

const LOOP_SECONDS = 16;
const DEBOUNCE_MS = 220;

interface Rendered {
	left: Float32Array;
	right: Float32Array;
	sampleRate: number;
	loop: boolean;
}

/**
 * The page's state: the code (the single source of truth), what it renders to,
 * and playback. Controls edit the code; any code change re-renders in a worker.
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
	const latest = useRef(0);
	const rendered = useRef<Rendered | null>(null);
	// play the next result: set by edits, cleared once played
	const playNext = useRef(false);
	const wantLoop = useRef(true);

	const start = useCallback((audio: Rendered) => {
		player.play(audio.left, audio.right, audio.sampleRate, audio.loop);
		setPlaying(true);
	}, []);

	useEffect(() => {
		const w = new Worker(new URL("./audio/worker.ts", import.meta.url), { type: "module" });
		worker.current = w;
		w.onmessage = (event: MessageEvent<RenderResponse>) => {
			const response = event.data;
			if (response.id !== latest.current) return;
			setRendering(false);
			if (response.type === "error") {
				setError(response.message);
				return;
			}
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
			rendered.current = audio;
			if (!player.unlocked) return;
			if (audio.loop ? wantLoop.current : playNext.current) start(audio);
			playNext.current = false;
		};
		return () => w.terminate();
	}, [start]);

	// any change to the code or the muted layers renders again, shortly after typing stops
	useEffect(() => {
		const id = ++latest.current;
		setRendering(true);
		const timer = setTimeout(() => {
			const request: RenderRequest = { type: "render", id, code, mute, loopSeconds: LOOP_SECONDS };
			worker.current?.postMessage(request);
		}, DEBOUNCE_MS);
		return () => clearTimeout(timer);
	}, [code, mute]);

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
		setCode(entry.code);
		setMute([]);
		setSummary(null);
		rendered.current = null;
		wantLoop.current = true;
		playNext.current = player.unlocked;
	}, []);

	/** edits from the editor or controls play the result as soon as it's ready */
	const edit = useCallback((next: string) => {
		playNext.current = true;
		setCode(next);
	}, []);

	const setParam = useCallback((name: string, raw: number) => {
		playNext.current = true;
		setCode((current) => setParamInCode(current, name, raw));
	}, []);

	const toggleLayer = useCallback((layer: string) => {
		playNext.current = true;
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
