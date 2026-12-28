import { EditorSelection, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { tick } from 'svelte';
import {
    type EmbeddableMarkdownEditor,
    type MarkdownEditorProps,
    descriptionEditorExtensions,
    focusOnClickInContainer,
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
        accessKey: null,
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
        get inputEl() {
            return view.contentDOM;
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

    focusOnClickInContainer(container, editor);

    return editor;
}

/**
 * Find the CodeMirror EditorView inside the given element, such as the edit modal's Description field.
 */
export function findEditorView(element: Element): EditorView {
    const editorElement = element.querySelector('.cm-editor');
    expect(editorElement).not.toBeNull();
    const view = EditorView.findFromDOM(editorElement as HTMLElement);
    expect(view).not.toBeNull();
    return view!;
}

/**
 * Replace all the text in the editor, as if typed by the user,
 * and wait for Svelte to apply the resulting state changes.
 */
export async function replaceEditorText(view: EditorView, text: string) {
    view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: text },
        userEvent: 'input.type',
    });
    await tick();
}
