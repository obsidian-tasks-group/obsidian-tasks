import { EditorSelection, EditorState, type Extension } from '@codemirror/state';
import { EditorView, keymap, runScopeHandlers } from '@codemirror/view';
import { type EmbeddableMarkdownEditor, descriptionEditorExtensions } from 'ui/EmbeddableMarkdownEditor';

type DescriptionEditorExtensionOptions = Parameters<typeof descriptionEditorExtensions>[0];

/**
 * Stands in for the Obsidian editor, which is passed to the callbacks.
 */
const editor = { name: 'stand-in for the editor' } as unknown as EmbeddableMarkdownEditor;

function createView(
    doc: string,
    options: Partial<DescriptionEditorExtensionOptions> = {},
    otherExtensions: Extension[] = [],
) {
    const allOptions: DescriptionEditorExtensionOptions = {
        placeholder: '',
        onEnter: () => true,
        onEscape: () => {},
        onSubmit: () => {},
        onBlur: () => {},
        onPaste: () => {},
        onChange: () => {},
        ...options,
    };
    const parent = document.createElement('div');
    document.body.appendChild(parent);
    const view = new EditorView({
        parent,
        state: EditorState.create({
            doc,
            extensions: [descriptionEditorExtensions(allOptions, editor), otherExtensions],
        }),
    });
    return { view, parent };
}

function paste(view: EditorView, text: string) {
    view.dispatch(view.state.replaceSelection(text), { userEvent: 'input.paste' });
}

function pressKey(view: EditorView, key: string, modifiers: KeyboardEventInit = {}) {
    return runScopeHandlers(view, new KeyboardEvent('keydown', { key, ...modifiers }), 'editor');
}

describe('DescriptionEditorExtensions', () => {
    let view: EditorView;

    afterEach(() => {
        view.destroy();
        document.body.innerHTML = '';
    });

    describe('keymap', () => {
        it.each([
            ['Enter', {}, [false, false]],
            ['Enter', { shiftKey: true }, [false, true]],
            ['Enter', { ctrlKey: true }, [true, false]],
        ] as const)('should call onEnter for %s %o', (key, modifiers, expectedArgs) => {
            const onEnter = vi.fn(() => true);
            ({ view } = createView('text', { onEnter }));

            const handled = pressKey(view, key, modifiers);

            expect(handled).toEqual(true);
            expect(onEnter).toHaveBeenCalledWith(editor, ...expectedArgs);
            expect(view.state.doc.toString()).toEqual('text');
        });

        it('should report Enter as not handled, if onEnter returns false', () => {
            ({ view } = createView('text', { onEnter: () => false }));

            expect(pressKey(view, 'Enter')).toEqual(false);
        });

        it('should call onEscape for Escape', () => {
            const onEscape = vi.fn();
            ({ view } = createView('text', { onEscape }));

            const handled = pressKey(view, 'Escape');

            expect(handled).toEqual(true);
            expect(onEscape).toHaveBeenCalledWith(editor);
        });
    });

    describe('paste', () => {
        it('should call onPaste when text is pasted', () => {
            const onPaste = vi.fn();
            ({ view } = createView('text', { onPaste }));
            const event = new Event('paste', { bubbles: true });

            view.contentDOM.dispatchEvent(event);

            expect(onPaste).toHaveBeenCalledWith(event, editor);
        });

        it('should insert pasted text without line breaks unchanged', () => {
            ({ view } = createView('ab'));
            view.dispatch({ selection: EditorSelection.cursor(1) });

            paste(view, 'x y');

            expect(view.state.doc.toString()).toEqual('ax yb');
            expect(view.state.selection.main.head).toEqual(4);
        });

        it('should keep pasted line breaks', () => {
            ({ view } = createView('ab'));
            view.dispatch({ selection: EditorSelection.cursor(1) });

            paste(view, 'x\ny');

            expect(view.state.doc.toString()).toEqual('ax\nyb');
            expect(view.state.selection.main.head).toEqual(4);
        });

        it('should replace each pasted line break with a space, if single line', () => {
            ({ view } = createView('ab', { singleLine: true }));
            view.dispatch({ selection: EditorSelection.cursor(1) });

            paste(view, 'x\ny\n\nz');

            expect(view.state.doc.toString()).toEqual('ax y  zb');
            expect(view.state.selection.main.head).toEqual(7);
        });
    });

    describe('access key', () => {
        it('should put the access key on the editable element', () => {
            ({ view } = createView('text', { accessKey: 't' }));

            expect(view.contentDOM.getAttribute('accesskey')).toEqual('t');
        });

        it('should not set an access key if there is none', () => {
            ({ view } = createView('text', { accessKey: null }));

            expect(view.contentDOM.hasAttribute('accesskey')).toEqual(false);
        });
    });

    describe('tab', () => {
        // Stands in for Obsidian's editor, which indents the line on Tab and un-indents it on Shift-Tab.
        // Instead of changing the indentation, it inserts a marker, to show which key it handled.
        const indentOnTab = keymap.of([
            {
                key: 'Tab',
                run: (view) => {
                    view.dispatch(view.state.replaceSelection('\t'));
                    return true;
                },
                shift: (view) => {
                    view.dispatch(view.state.replaceSelection('<'));
                    return true;
                },
            },
        ]);

        /**
         * Create the editor, and wait until it has turned on tab focus mode,
         * which happens just after it has been created.
         */
        async function createViewWithIndentOnTab() {
            const result = createView('text', {}, [indentOnTab]);
            await Promise.resolve();
            return result;
        }

        // keyCode, as for a real key press, as CodeMirror's tab focus mode recognises Tab by it
        const tab = { key: 'Tab', keyCode: 9 };

        it.each([
            { name: 'Tab', shiftKey: false },
            { name: 'Shift-Tab', shiftKey: true },
        ])('should leave $name to the browser, to move to another field', async ({ shiftKey }) => {
            ({ view } = await createViewWithIndentOnTab());
            view.dispatch({ selection: EditorSelection.cursor(4) });

            // cancelable, as for a real key press, so that defaultPrevented shows whether the key was handled
            const event = new KeyboardEvent('keydown', { ...tab, shiftKey, cancelable: true });

            view.contentDOM.dispatchEvent(event);

            expect(view.state.doc.toString()).toEqual('text');
            // So that the browser moves the focus to the next or previous field
            expect(event.defaultPrevented).toEqual(false);
        });

        it.each([
            { name: 'Tab', shiftKey: false },
            { name: 'Shift-Tab', shiftKey: true },
        ])('should let $name reach elements outside the editor, such as the modal', async ({ shiftKey }) => {
            let parent: HTMLElement;
            ({ view, parent } = await createViewWithIndentOnTab());
            const reachedParent = vi.fn();
            parent.addEventListener('keydown', reachedParent);

            // bubbles, as for a real key press, so that elements outside the editor can receive it
            const event = new KeyboardEvent('keydown', { ...tab, shiftKey, bubbles: true, cancelable: true });

            view.contentDOM.dispatchEvent(event);

            expect(reachedParent).toHaveBeenCalledTimes(1);
        });
    });

    describe('placeholder', () => {
        it('should show the placeholder in an empty editor', () => {
            let parent: HTMLElement;
            ({ view, parent } = createView('', { placeholder: 'Take out the trash' }));

            expect(parent.querySelector('.cm-placeholder')?.textContent).toEqual('Take out the trash');
        });
    });
});
