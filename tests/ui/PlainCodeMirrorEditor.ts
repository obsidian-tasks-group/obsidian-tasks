import { EditorSelection, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import {
    type EmbeddableMarkdownEditor,
    type MarkdownEditorProps,
    descriptionEditorExtensions,
} from 'ui/EmbeddableMarkdownEditor';

/**
 * A test stand-in for {@link createEmbeddableMarkdownEditor}, which needs a running Obsidian.
 *
 * It uses a plain CodeMirror EditorView with the same {@link descriptionEditorExtensions},
 * so tests of the edit modal run through real CodeMirror.
 * Only Obsidian's own editor class, and so Obsidian's auto-complete and Markdown rendering, are missing.
 *
 * The options `cls` and `onBlur` are not supported.
 */
export function createPlainCodeMirrorEditor(
    container: HTMLElement,
    options: Partial<MarkdownEditorProps>,
): EmbeddableMarkdownEditor {
    const allOptions: MarkdownEditorProps = {
        cursorLocation: { anchor: 0, head: 0 },
        value: '',
        cls: '',
        placeholder: '',
        singleLine: false,
        onEnter: () => false,
        onEscape: () => {},
        onSubmit: () => {},
        onBlur: () => {},
        onPaste: () => {},
        onChange: () => {},
        ...options,
    };

    const editor: EmbeddableMarkdownEditor = {
        get value() {
            return view.state.doc.toString();
        },
        destroy: () => view.destroy(),
    };

    const view = new EditorView({
        parent: container,
        state: EditorState.create({
            doc: allOptions.value,
            selection: allOptions.cursorLocation
                ? EditorSelection.range(allOptions.cursorLocation.anchor, allOptions.cursorLocation.head)
                : undefined,
            extensions: [
                descriptionEditorExtensions(allOptions, editor),
                EditorView.updateListener.of((update) => {
                    if (update.docChanged) allOptions.onChange(update);
                }),
            ],
        }),
    });

    return editor;
}
