import { type App, setIcon } from 'obsidian';
import { Modal } from 'obsidian';
import { mount, unmount } from 'svelte';

import EditTask from 'ui/EditTask.svelte';
import type { Task } from 'Task/Task';
import { StatusRegistry } from 'Statuses/StatusRegistry';
import { Status } from 'Statuses/Status';
import { OptionsModal, type SettingsSaver } from 'Obsidian/OptionsModal';
import { type MarkdownEditorProps, createEmbeddableMarkdownEditor } from 'ui/EmbeddableMarkdownEditor';

export interface TaskModalParams {
    app: App;
    task: Task;
    onSaveSettings: SettingsSaver;
    onSubmit: (updatedTasks: Task[]) => void;
    onCancel?: () => void;
    allTasks: Task[];
}

export class TaskModal extends Modal {
    public readonly task: Task;
    public readonly onSaveSettings: SettingsSaver;
    public readonly onSubmit: (updatedTasks: Task[]) => void;
    public readonly allTasks: Task[];
    private _editTaskComponent: ReturnType<typeof mount> | undefined;

    constructor({ app, task, onSaveSettings, onSubmit, onCancel, allTasks }: TaskModalParams) {
        super(app);

        this.task = task;
        this.allTasks = allTasks;
        this.onSaveSettings = onSaveSettings;
        this.onSubmit = (updatedTasks: Task[]) => {
            if (updatedTasks.length > 0) {
                onSubmit(updatedTasks);
            } else if (onCancel) {
                onCancel();
            }
            this.close();
        };
    }

    public onOpen(): void {
        this.titleEl.setText('Create or edit Task');
        this.modalEl.addClass('tasks-edit-modal-container');

        const optionsButton = this.modalEl.createEl('button', {
            cls: [
                // Add same classes as the default Obsidian modal close button:
                'modal-close-button',
                'mod-raised',
                'clickable-icon',
                // But overload the 'inset-inline-end' property for a correct position:
                'modal-option-button',
            ],
        });
        setIcon(optionsButton, 'settings');
        optionsButton.onclick = () => {
            const optionsModal = new OptionsModal({
                app: this.app,
                onSave: () => this.onSaveSettings(),
            });
            optionsModal.open();
        };

        const { contentEl } = this;

        const statusOptions = this.getKnownStatusesAndCurrentTaskStatusIfNotKnown();

        this._editTaskComponent = mount(EditTask, {
            target: contentEl,
            props: {
                task: this.task,
                statusOptions: statusOptions,
                onSubmit: this.onSubmit,
                allTasks: this.allTasks,
                createDescriptionEditor: (container: HTMLElement, options: Partial<MarkdownEditorProps>) =>
                    createEmbeddableMarkdownEditor(this.app, container, options),
            },
        });
    }

    /**
     * If the task being edited has an unknown status, make sure it is added
     * to the dropdown list.
     * This allows the user to switch to a different status and then change their
     * mind and return to the initial status.
     */
    private getKnownStatusesAndCurrentTaskStatusIfNotKnown() {
        const statusOptions: Status[] = StatusRegistry.getInstance().registeredStatuses;
        if (StatusRegistry.getInstance().bySymbol(this.task.status.symbol) === Status.EMPTY) {
            statusOptions.push(this.task.status);
        }
        return statusOptions;
    }

    public onClose(): void {
        if (this._editTaskComponent) {
            void unmount(this._editTaskComponent);
            this._editTaskComponent = undefined;
        }
        const { contentEl } = this;
        contentEl.empty();
    }
}
