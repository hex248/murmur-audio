import { javascript } from "@codemirror/lang-javascript";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import CodeMirror from "@uiw/react-codemirror";
import { useMemo } from "react";

const theme = EditorView.theme(
	{
		"&": { color: "#ededed", backgroundColor: "transparent", height: "100%" },
		"&.cm-focused": { outline: "none" },
		".cm-scroller": { fontFamily: "var(--font-mono)", fontSize: "12.5px", lineHeight: "1.65" },
		".cm-content": { caretColor: "#b6ff3b", padding: "14px 0" },
		".cm-cursor": { borderLeftColor: "#b6ff3b", borderLeftWidth: "2px" },
		".cm-gutters": { backgroundColor: "transparent", color: "#4a4a4a", border: "none" },
		".cm-activeLine": { backgroundColor: "#b6ff3b0d" },
		".cm-activeLineGutter": { backgroundColor: "transparent", color: "#b6ff3b" },
		"&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": {
			backgroundColor: "#b6ff3b40 !important",
		},
		".cm-matchingBracket": { backgroundColor: "#b6ff3b33", color: "#b6ff3b" },
	},
	{ dark: true },
);

const highlight = HighlightStyle.define([
	{ tag: [t.keyword, t.controlKeyword, t.moduleKeyword], color: "#b6ff3b" },
	{ tag: [t.string, t.special(t.string)], color: "#d9ffa0" },
	{ tag: [t.number, t.bool], color: "#ffffff", fontWeight: "700" },
	{ tag: [t.comment, t.lineComment, t.blockComment], color: "#5c6b4a", fontStyle: "italic" },
	{
		tag: [t.function(t.variableName), t.function(t.propertyName)],
		color: "#ededed",
		fontWeight: "500",
	},
	{ tag: [t.propertyName, t.definition(t.propertyName)], color: "#9ccf4a" },
	{ tag: [t.typeName, t.className], color: "#b6ff3b" },
	{ tag: [t.operator, t.punctuation, t.bracket], color: "#7a7a7a" },
]);

export function Editor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
	const extensions = useMemo(
		() => [
			javascript({ typescript: true }),
			theme,
			syntaxHighlighting(highlight),
			EditorView.lineWrapping,
		],
		[],
	);
	return (
		<CodeMirror
			value={value}
			onChange={onChange}
			extensions={extensions}
			theme="none"
			height="100%"
			basicSetup={{ foldGutter: false, highlightActiveLine: true, autocompletion: false }}
			aria-label="sound code"
		/>
	);
}
