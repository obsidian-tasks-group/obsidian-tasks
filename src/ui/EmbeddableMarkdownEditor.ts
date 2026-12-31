/*
Copyright 2024 Matthew Meyers, Fevol

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associateddocumentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included
    in all copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS
    OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL
    THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
    FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
    DEALINGS IN THE SOFTWARE.
 */

/**
 * All credits go to mgmeyers for figuring out how to grab the proper editor prototype
 * 	 and making it easily deployable
 * Changes made to the original code:
 * 	 - Refactored to JS-only syntax (original code made use of React)
 * 	 - Added blur completion
 * 	 - Added some comments on how the code functions
 * 	 - Made editor settings fully optional
 * 	 - Allow all editor commands to function on this editor
 * 	 - Added typings for the editor(s) (will be added to obsidian-typings)
 * Make sure to also check out the original source code here: https://github.com/mgmeyers/obsidian-kanban/blob/main/src/components/Editor/MarkdownEditor.tsx
 */

/**
 * Tasks' copy of this file started from Fevol's version:
 * https://gist.github.com/Fevol/caa478ce303e69eabede7b12b2323838
 *
 * Luc Kusters' work on adding it to Tasks provided many ideas for its use in the edit modal:
 * https://github.com/ljbkusters/obsidian-tasks/tree/feat-1763-add-embeddable-markdown-editor
 *
 * For how to use this file, see {@link createEmbeddableMarkdownEditor}.
 *
 * To keep this file easy to compare with Fevol's version, avoid removing or rearranging its code,
 * unless that code is harmful.
 */

import { Scope } from 'obsidian';
import type { App, Component, Editor, TFile, WorkspaceLeaf } from 'obsidian';

import { EditorSelection, EditorState, Prec } from '@codemirror/state';
import type { Extension } from '@codemirror/state';
import { EditorView, ViewPlugin, keymap, placeholder } from '@codemirror/view';
import type { ViewUpdate } from '@codemirror/view';

import { around } from 'monkey-around';

/*
 * Minimal declarations of the private Obsidian API used here.
 * They are declared locally, rather than importing 'obsidian-typings', because importing
 * that package augments the 'obsidian' module and breaks the type-checking of other code.
 */

interface PrivateApp {
    embedRegistry: {
        embedByExtension: {
            md: (context: { app: App; containerEl: HTMLElement }, file: TFile | null, subpath: string) => unknown;
        };
    };
    workspace: { activeEditor: unknown };
    nativeChrome: { canShowSuggestions(): boolean } | null;
}

interface WidgetEditorView {
    editable: boolean;
    editMode?: object;
    showEditor(): void;
    unload(): void;
}

interface MarkdownBaseView extends Component {
    app: App;
    editor: Editor & { cm: EditorView };
    editorEl: HTMLElement;
    containerEl: HTMLElement;
    activeCM: EditorView;
    owner: { editMode?: unknown; editor?: Editor };
    _loaded: boolean;
    set(value: string, clear?: boolean): void;
    onUpdate(update: ViewUpdate, changed: boolean): void;
    buildLocalExtensions(): Extension[];
    destroy(): void;
}

type MarkdownBaseViewConstructor = new (app: App, container: HTMLElement, owner: object) => MarkdownBaseView;

function privateApp(app: App) {
    return app as unknown as PrivateApp;
}

function resolveEditorPrototype(app: App) {
    // Create a temporary editor to resolve the prototype of ScrollableMarkdownEditor
    const widgetEditorView = privateApp(app).embedRegistry.embedByExtension.md(
        { app, containerEl: createDiv() },
        null,
        '',
    ) as WidgetEditorView;

    // Mark as editable to instantiate the editor
    widgetEditorView.editable = true;
    widgetEditorView.showEditor();
    const MarkdownEditor = Object.getPrototypeOf(Object.getPrototypeOf(widgetEditorView.editMode!));

    // Unload to remove the temporary editor
    widgetEditorView.unload();

    return MarkdownEditor.constructor as MarkdownBaseViewConstructor;
}

let editorClass: ReturnType<typeof createEmbeddableMarkdownEditorClass> | undefined;

/**
 * Create an Obsidian Markdown editor in {@link container}, for example for a field in a modal.
 *
 * The caller must call {@link EmbeddableMarkdownEditor.destroy} when it no longer needs the editor.
 *
 * - Every option in {@link MarkdownEditorProps} is optional.
 * - The returned {@link EmbeddableMarkdownEditor} gives the text in `value`, the element to focus in `inputEl`,
 *   and `destroy()`.
 * - The CodeMirror extensions that the editor adds, such as single-line mode, are in {@link descriptionEditorExtensions}.
 *   They are exported so that tests can use them with a plain CodeMirror editor, without Obsidian.
 *
 * The editor class is created on first use, because it can only be found from a running Obsidian {@link App}.
 *
 * @example
 * const editor = createEmbeddableMarkdownEditor(app, containerEl, {
 *     value: 'Take out the trash',
 *     placeholder: 'Describe the task',
 *     singleLine: true,
 *     onChange: () => console.log(editor.value),
 *     onEnter: () => {
 *         save(editor.value);
 *         return true;
 *     },
 *     onEscape: () => close(),
 * });
 * editor.inputEl.focus();
 *
 * // Later, when it is no longer needed:
 * editor.destroy();
 */
export function createEmbeddableMarkdownEditor(
    app: App,
    container: HTMLElement,
    options: Partial<MarkdownEditorProps>,
): EmbeddableMarkdownEditor {
    editorClass ??= createEmbeddableMarkdownEditorClass(app);
    return new editorClass(app, container, options);
}

/**
 * An Obsidian Markdown editor, created by {@link createEmbeddableMarkdownEditor}.
 * These are the parts of the editor that callers use.
 */
export interface EmbeddableMarkdownEditor {
    /**
     * The editor's current text, for example to read in {@link MarkdownEditorProps.onChange}.
     * It is read-only, as the text is changed by the user typing. To set the starting text,
     * use {@link MarkdownEditorProps.value}.
     */
    readonly value: string;

    /** The element to focus, to type in the editor. The editor's container cannot take the focus. */
    readonly inputEl: HTMLElement;

    /**
     * Remove the editor, and undo its changes to Obsidian, such as its key scope.
     * Callers must call this when they no longer need the editor.
     */
    destroy(): void;
}

/**
 * The options for {@link createEmbeddableMarkdownEditor}. Callers can give any of them.
 */
export interface MarkdownEditorProps {
    /**
     * Where the cursor starts, as positions in the text. If `anchor` and `head` differ, the text between them
     * starts selected. By default, the cursor starts at the start of the text.
     */
    cursorLocation?: { anchor: number; head: number };

    /** The text that the editor starts with. To read the current text, use {@link EmbeddableMarkdownEditor.value}. */
    value?: string;

    /** A CSS class to add to the editor's own element, for example to style it for a particular use. */
    cls?: string;

    /** Text shown while the editor is empty, as a hint of what to type. */
    placeholder?: string;

    /** The access key that focuses the editor, or null for none. */
    accessKey?: string | null;

    /** If true, line breaks inserted by paste or drop are replaced by spaces. */
    singleLine?: boolean;

    /**
     * For when the user presses Enter, for example to save the text.
     * `mod` is whether Ctrl (Cmd on Mac) was held, and `shift` whether Shift was held.
     * Return true if Enter was handled, or false to let the editor handle it as usual.
     */
    onEnter: (editor: EmbeddableMarkdownEditor, mod: boolean, shift: boolean) => boolean;

    /** For when the user presses Escape, for example to close a modal without saving. */
    onEscape: (editor: EmbeddableMarkdownEditor) => void;

    /** For when the user submits the editor's text, for example to save it. */
    onSubmit: (editor: EmbeddableMarkdownEditor) => void;

    /** For when the editor loses the focus, for example to save its text. */
    onBlur: (editor: EmbeddableMarkdownEditor) => void;

    /** For when the user pastes in to the editor, before the text is inserted, for example to handle the paste itself. */
    onPaste: (e: ClipboardEvent, editor: EmbeddableMarkdownEditor) => void;

    /** For when the text changes, for example to read the new text from {@link EmbeddableMarkdownEditor.value}. */
    onChange: (update: ViewUpdate) => void;
}

const defaultProperties: MarkdownEditorProps = {
    cursorLocation: { anchor: 0, head: 0 },
    value: '',
    cls: '',
    placeholder: '',
    accessKey: null,
    singleLine: false,

    onEnter: () => false,
    onEscape: () => {},
    onSubmit: () => {},
    // NOTE: Blur takes precedence over Escape (this can be changed)
    onBlur: () => {},
    onPaste: () => {},
    onChange: () => {},
};

/**
 * Every change to the text, such as typing or pasting, passes through this filter.
 * It replaces each line break in the resulting text with a space.
 *
 * The original change is kept, so that its details, such as whether it was a paste, are kept too.
 * The replacements are added after it: `sequential: true` means that their positions are
 * in the text after the original change. CodeMirror then moves the cursor to match.
 */
const singleLineFilter = EditorState.transactionFilter.of((tr) => {
    const doc = tr.newDoc;
    const changes: { from: number; to: number; insert: string }[] = [];
    for (let lineNumber = 1; lineNumber < doc.lines; lineNumber++) {
        const lineEnd = doc.line(lineNumber).to;
        changes.push({ from: lineEnd, to: lineEnd + 1, insert: ' ' });
    }
    return [tr, { changes, sequential: true }];
});

/**
 * Make Tab and Shift-Tab move to the next or previous field, instead of indenting the line,
 * as Obsidian's editor would.
 *
 * In CodeMirror's tab focus mode, CodeMirror skips its key bindings for Tab, without stopping the key,
 * so that elements outside the editor, such as Obsidian's modal, still receive it.
 */
const tabMovesFocus = ViewPlugin.define((view) => {
    // CodeMirror creates its plugins before it can handle keys, so the mode can only be
    // turned on once the editor has been created.
    queueMicrotask(() => view.setTabFocusMode(true));
    return {};
});

/**
 * The CodeMirror extensions that the Description editor adds to Obsidian's Markdown editor.
 * Exported, so that they can be tested with a plain CodeMirror EditorView.
 */
export function descriptionEditorExtensions(
    options: MarkdownEditorProps,
    editor: EmbeddableMarkdownEditor,
): Extension[] {
    const extensions: Extension[] = [];
    if (options.placeholder) extensions.push(placeholder(options.placeholder));
    // On the editable element, as the editor's container cannot take the focus
    if (options.accessKey) extensions.push(EditorView.contentAttributes.of({ accesskey: options.accessKey }));
    if (options.singleLine) extensions.push(singleLineFilter);
    extensions.push(
        tabMovesFocus,

        /* Editor extension for handling specific user inputs */
        EditorView.domEventHandlers({
            paste: (event) => {
                options.onPaste(event, editor);
            },
        }),

        Prec.highest(
            keymap.of([
                {
                    key: 'Enter',
                    run: () => options.onEnter(editor, false, false),
                    shift: () => options.onEnter(editor, false, true),
                },
                {
                    key: 'Mod-Enter',
                    run: () => options.onEnter(editor, true, false),
                    shift: () => options.onEnter(editor, true, true),
                },
                {
                    key: 'Escape',
                    run: () => {
                        options.onEscape(editor);
                        return true;
                    },
                    preventDefault: true,
                },
            ]),
        ),
    );
    return extensions;
}

/**
 * Focus the editor when the user clicks or taps in its container, but not on its text,
 * such as in the space below a single line of text, which CodeMirror does not handle.
 *
 * This listens for 'click', as iOS only shows the keyboard if the focus moves during a tap.
 */
export function focusOnClickInContainer(container: HTMLElement, editor: EmbeddableMarkdownEditor) {
    container.addEventListener('click', (event) => {
        if (!editor.inputEl.contains(event.target as Node)) editor.inputEl.focus();
    });
}

function createEmbeddableMarkdownEditorClass(app: App) {
    return class EmbeddableMarkdownEditorImpl extends resolveEditorPrototype(app) implements EmbeddableMarkdownEditor {
        options: MarkdownEditorProps;
        initial_value: string;
        scope: Scope;
        private readonly removeSetActiveLeafPatch: () => void;
        private readonly removeNativeSuggestionPatch: () => void;

        /**
         * Construct the editor
         * @remark Takes 5ms to fully construct and attach
         * @param app - Reference to App instance
         * @param container - Container element to add the editor to
         * @param options - Options for controling the initial state of the editor
         */
        constructor(app: App, container: HTMLElement, options: Partial<MarkdownEditorProps>) {
            super(app, container, {
                app,
                // This mocks the MarkdownView functions, which is required for proper functioning of scrolling
                onMarkdownScroll: () => {},
                getMode: () => 'source',
            });
            this.options = { ...defaultProperties, ...options };
            this.initial_value = this.options.value!;
            this.scope = new Scope(this.app.scope);
            // NOTE: Hotkeys take precedence over CM keymap, so scope is introduced to allow for specific hotkeys to be overwritten
            //   In this case, since Mod+Enter is linked to the "Open link in new leaf" command, but it is also the default user action for submitting the editor,
            //      the scope is used to prevent the hotkey from executing (by returning `true`)
            // TODO: It is also possible to allow both behaviours to coexist:
            //     1) Fetch the command via hotkeyManager
            //     2) Execute the command callback
            //     3) Return the result of the callback (callback returns false if callback could not execute)
            //     		(In this case, if cursor is not on a link token, the callback will return false, and onEnter will be applied)
            this.scope.register(['Mod'], 'Enter', () => {
                return true;
            });

            // Since the commands expect that this is a MarkdownView (with editMode as the Editor itself),
            //   we need to mock this by setting both the editMode and editor to this instance and its containing view respectively
            this.owner.editMode = this;
            this.owner.editor = this.editor;

            this.set(options.value || '');
            this.removeSetActiveLeafPatch = around(this.app.workspace, {
                // @ts-expect-error (Incorrectly matches the deprecated setActiveLeaf method)
                setActiveLeaf:
                    (oldMethod: (leaf: WorkspaceLeaf, params?: { focus?: boolean }) => void) =>
                    (leaf: WorkspaceLeaf, params: { focus?: boolean }) => {
                        // If the editor is currently focused, prevent the workspace setting the focus to a workspaceLeaf instead
                        if (!this.activeCM.hasFocus) oldMethod.call(this.app.workspace, leaf, params);
                    },
            });

            // On mobile, Obsidian can show editor suggestions in a native list tied to the mobile toolbar,
            // which the modal hides. While the editor is focused, use the popover suggestions instead.
            const { nativeChrome } = privateApp(this.app);
            this.removeNativeSuggestionPatch = nativeChrome
                ? around(nativeChrome, {
                      canShowSuggestions: (oldMethod: () => boolean) => () =>
                          !this.activeCM.hasFocus && oldMethod.call(nativeChrome),
                  })
                : () => {};

            // When the editor loses focus, always remove its key scope, so that keys go to
            // the scope underneath again, such as the modal's, and execute onBlur
            // NOTE: Apparently Chrome does a weird thing where removing an element from the DOM triggers a blur event
            //		 (Hence why the ._loaded check is necessary)
            this.editor.cm.contentDOM.addEventListener('blur', () => {
                this.app.keymap.popScope(this.scope);
                if (this._loaded) this.options.onBlur(this);
            });

            // Whenever the editor is focused, set the activeEditor to the mocked view (this.owner)
            // This allows for the editorCommands to actually work
            this.editor.cm.contentDOM.addEventListener('focusin', () => {
                this.app.keymap.pushScope(this.scope);
                privateApp(this.app).workspace.activeEditor = this.owner;
            });

            // So that EmbeddableMarkdownEditor.scss styles the container like a text field
            container.classList.add('tasks-embeddable-markdown-editor');
            focusOnClickInContainer(container, this);
            if (options.cls) this.editorEl.classList.add(options.cls);
            if (options.cursorLocation) {
                this.editor.cm.dispatch({
                    selection: EditorSelection.range(options.cursorLocation.anchor, options.cursorLocation.head),
                });
            }
        }

        get value() {
            return this.editor.cm.state.doc.toString();
        }

        get inputEl(): HTMLElement {
            return this.activeCM.contentDOM;
        }

        onUpdate(update: ViewUpdate, changed: boolean) {
            super.onUpdate(update, changed);
            if (changed) this.options.onChange(update);
        }

        /**
         * Loads the CM extensions for rendering Markdown and handling user inputs
         * Note that other plugins will not be able to send updates to these extensions to change configurations
         */
        buildLocalExtensions(): Extension[] {
            const extensions = super.buildLocalExtensions();
            extensions.push(...descriptionEditorExtensions(this.options, this));

            /* Additional Editor extensions (renderers, ...) */

            return extensions;
        }

        /**
         * Ensure that the editor is properly destroyed when the view is closed
         */
        destroy(): void {
            // Remove the patch here: unload() would not remove it, as the editor is never loaded as a Component
            this.removeSetActiveLeafPatch();
            this.removeNativeSuggestionPatch();
            if (this._loaded) this.unload();
            this.app.keymap.popScope(this.scope);
            this.app.workspace.activeEditor = null;
            this.containerEl.empty();
            super.destroy();
        }
    };
}
