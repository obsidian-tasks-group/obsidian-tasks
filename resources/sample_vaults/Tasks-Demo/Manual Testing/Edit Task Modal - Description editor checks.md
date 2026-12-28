# Edit Task Modal - Description editor checks

> [!Tip]
> These are time-consuming to run:
> they only need to be run if the Modal code or any of its CSS is being modified.

The Description field in the 'Create or edit Task' modal is an embedded Obsidian Markdown editor.
Much of its behaviour depends on Obsidian itself, so cannot be covered by automated tests.
These checks cover that behaviour.

Unless a step says otherwise, open the modal on the task in [[Edit Task Modal samples#Task to edit]].

## Opening and closing

- [ ] #task When the modal opens, the cursor is at the end of the Description, and the field shows the focus ring
- [ ] #task **Enter** in the Description applies the edit and closes the modal
- [ ] #task **Ctrl-Enter** (**Cmd-Enter** on Mac) in the Description applies the edit, and does not open a link in a new tab
- [ ] #task **Escape** in the Description closes the modal without saving
- [ ] #task Click in the Description, then in the Due field, and press **Escape**: the modal closes
- [ ] #task After closing the modal, run **Tasks: Create or edit task** again from the hotkey or command palette, without clicking anywhere first: the modal opens

## Editing

- [ ] #task Typing `[[` shows suggestions of notes, and choosing one with the arrow keys and **Enter** inserts the link, without applying the edit
- [ ] #task Typing `#` shows suggestions of tags
- [ ] #task Pasting text that contains line breaks replaces each line break with a space
- [ ] #task Right-clicking the Description shows Obsidian's editor menu, and **Add link** works

## Keyboard navigation

- [ ] #task **Tab** in the Description moves to the next field, and does not indent the text
- [ ] #task **Shift-Tab** in the Description does not un-indent the text, and the focus stays in the modal
- [ ] #task **Tab** through to **Options**, then **Tab** again: the focus goes back to the Description
- [ ] #task From another field, the Description's access key, **Alt-T** (**Ctrl-Opt-T** on Mac), puts the cursor in the Description

## Mouse

- [ ] #task With the focus in another field, click in the Description below its text: the cursor goes into the Description
- [ ] #task Clicking on the Description's text puts the cursor where you click

## Appearance

- [ ] #task The Description has a border like the other fields, is two or three lines high, and can be resized by dragging its bottom right corner
- [ ] #task With **Show line number** turned on in Obsidian's **Editor** settings, the Description shows no line number
- [ ] #task The Description's text is the same font and size as the other fields' text

To compare the fonts exactly, paste this in to the developer tools' Console while the modal is open. The last line should say `true`:

```js
const rows = {};
for (const [name, selector] of [['Created', '#created'], ['Due', '#due'], ['Description', '#description .cm-content']]) {
    const element = document.querySelector(selector);
    if (!element) {
        rows[name] = { fontSize: 'not found - is the modal open, and is this field shown?' };
        continue;
    }
    const s = getComputedStyle(element);
    rows[name] = { fontSize: s.fontSize, fontFamily: s.fontFamily };
}
console.table(rows);
console.log('Description font matches Due:', ['fontSize', 'fontFamily'].every((key) => rows.Description?.[key] === rows.Due?.[key]));
```

## Mobile

- [ ] #task On a phone, tapping in the empty part of the Description shows the keyboard
- [ ] #task On a phone, with the keyboard showing for the Description, and then for a date field, **Apply** and **Cancel** are visible above the keyboard, and work on the first tap
- [ ] #task On a phone, tapping the status dropdown or a priority does not add blank space below the buttons

## Clean-up of the editor

The editor wraps Obsidian's `setActiveLeaf()` while the modal is open, and must remove that wrapper again when the modal closes.

- [ ] #task Opening and closing the modal does not leave wrappers around `setActiveLeaf()`, checked as below

1. Reload Obsidian.
2. Paste this in to the developer tools' Console, and note the number:

    ```js
    function layers() {
        let n = 0;
        for (let f = app.workspace.setActiveLeaf; f && f !== Function.prototype; f = Object.getPrototypeOf(f)) n++;
        return n;
    }
    console.log('setActiveLeaf layers:', layers());
    ```

3. Open the modal and close it with **Escape**, three times.
4. Run `console.log('setActiveLeaf layers:', layers());` again: the number should be unchanged.
   - If it has gone up by 2 for each opening, the wrapper is not being removed.
