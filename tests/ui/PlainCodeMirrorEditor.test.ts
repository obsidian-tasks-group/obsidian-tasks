import { EditorView } from '@codemirror/view';
import { createPlainCodeMirrorEditor } from './PlainCodeMirrorEditor';

describe('createPlainCodeMirrorEditor', () => {
    let container: HTMLElement;

    beforeEach(() => {
        container = document.createElement('div');
        document.body.appendChild(container);
    });

    afterEach(() => {
        document.body.innerHTML = '';
    });

    function findView() {
        return EditorView.findFromDOM(container.querySelector('.cm-editor') as HTMLElement)!;
    }

    it('should show the initial value', () => {
        const editor = createPlainCodeMirrorEditor(container, { value: 'Take out the trash' });

        expect(editor.value).toEqual('Take out the trash');
        expect(container.querySelector('.cm-content')?.textContent).toEqual('Take out the trash');
        expect(editor.inputEl).toBe(container.querySelector('.cm-content'));

        editor.destroy();
    });

    it('should call onChange, and update the value, when the text changes', () => {
        const onChange = vi.fn();
        const editor = createPlainCodeMirrorEditor(container, { value: 'ab', onChange });

        findView().dispatch({ changes: { from: 1, insert: 'x' } });

        expect(onChange).toHaveBeenCalledTimes(1);
        expect(editor.value).toEqual('axb');

        editor.destroy();
    });

    it("should use the Description editor's extensions", () => {
        const editor = createPlainCodeMirrorEditor(container, { value: 'ab', singleLine: true });

        findView().dispatch({ changes: { from: 1, insert: 'x\ny' } });

        expect(editor.value).toEqual('ax yb');

        editor.destroy();
    });

    it('should remove the editor from its container when destroyed', () => {
        const editor = createPlainCodeMirrorEditor(container, {});

        editor.destroy();

        expect(container.querySelector('.cm-editor')).toBeNull();
    });
});
