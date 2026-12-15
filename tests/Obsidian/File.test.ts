import { readFileSync } from 'fs';
import { verify } from '@approval-tests/approvals/lib/Providers/Vitest/VitestApprovals';
import moment from 'moment';
import type { MetadataCache, Vault, Workspace } from 'obsidian';
import { findLineNumberOfTaskToToggle, initializeFile, replaceTaskWithTasks } from 'Obsidian/File';
import { Task } from 'Task/Task';
import { TaskLocation } from 'Task/TaskLocation';
import type { MockTogglingDataForTesting } from 'lib/MockDataCreator';
import { createTFile } from '../__mocks__/obsidian';
import { createTestTasksFile } from '../TestingTools/TasksFileHelpers';

window.moment = moment;

/**
 * A function to help test File.findLineNumberOfTaskToToggle()
 *
 * It uses mock data to simulate user behaviour.
 *
 * This is a fragile method of testing, but right now is better than no automated
 * testing at all.
 *
 * Input files for {@link jsonFileName} are in `tests/__test_data__/MockDataForTogglingTasks`
 * They are created by:
 *   1. setting logDataForMocking to true in File.ts.
 *   2. Running a local build on the plugin
 *   3. Showing the console
 *   4. Setting up a small markdown file with the scenario to test
 *   5. Working the steps required to make the toggle operation fail
 *   6. Grabbing the console output
 *   7. Pasting it in to a new JSON file in `tests/__test_data__/MockDataForTogglingTasks`
 *   8. Auto-formatting the JSON so that it is readable.
 * @param jsonFileName
 * @param taskLineToToggle
 * @param expectedLineNumber
 * @param actualIncorrectLineFound - optional, only needed if the wrong line would be toggled.
 */
function testFindLineNumberOfTaskToToggle(
    jsonFileName: string,
    taskLineToToggle: string,
    expectedLineNumber: number | undefined,
    actualIncorrectLineFound?: string,
) {
    // Arrange
    const data = readFileSync('tests/__test_data__/MockDataForTogglingTasks/' + jsonFileName, 'utf-8');
    const everything: MockTogglingDataForTesting = JSON.parse(data);
    expect(everything.taskData.originalMarkdown).toEqual(taskLineToToggle);

    // Act
    const originalTask = everything.taskData;
    const fileLines = everything.fileData.fileLines;
    const listItemsCache = everything.cacheData.listItemsCache;

    let errorString: string | undefined;
    const captureError = (message: string) => {
        errorString = message;
    };

    const result = findLineNumberOfTaskToToggle(
        originalTask,
        fileLines,
        listItemsCache,
        captureError.bind(errorString),
    );

    // Assert
    let descriptionOfOutcome = '';
    if (errorString !== undefined) {
        descriptionOfOutcome = errorString;
    } else if (result === undefined) {
        descriptionOfOutcome = 'Could not find line for task';
    } else {
        descriptionOfOutcome = 'Success. Line found OK. No error reported.';
    }
    verify(descriptionOfOutcome);

    if (expectedLineNumber !== undefined) {
        expect(result).not.toBeUndefined();
        expect(result).toEqual(expectedLineNumber);

        const expectedLine = actualIncorrectLineFound ? actualIncorrectLineFound : everything.taskData.originalMarkdown;
        expect(everything.fileData.fileLines[result!]).toEqual(expectedLine);
    } else {
        expect(result).toBeUndefined();
    }
}

beforeEach(() => {
    vi.setSystemTime(new Date('2026-12-14'));
});

afterAll(() => {
    vi.useRealTimers();
});

function simulateFileInVault(path: string, lines: string[]) {
    const file = createTFile(path);
    const tasksFile = createTestTasksFile(file.path);
    let contents = lines.join('\n');
    const listItems = lines.map((line, index) => {
        // Note: assumption that there is one top level task per line in file
        const offset = index === 0 ? 0 : lines[0].length + 1;
        return {
            parent: -1,
            task: ' ',
            position: {
                start: { line: index, col: 0, offset },
                end: { line: index, col: line.length, offset: offset + line.length },
            },
        };
    });
    const getFileContent = async () => contents;
    const vault: Pick<Vault, 'getFileByPath' | 'read' | 'modify' | 'process'> = {
        getFileByPath: () => file,
        read: getFileContent,
        modify: async (_file, updatedContents) => {
            contents = updatedContents;
        },
        process: async (_file, update) => {
            contents = update(contents);
            return contents;
        },
    };
    initializeFile({
        vault: vault as Vault,
        metadataCache: { getFileCache: () => ({ listItems }) } as unknown as MetadataCache,
        workspace: {} as Workspace,
    });
    return { tasksFile, getFileContent };
}

describe('replaceTaskWithTasks', () => {
    it('should preserve both edits when two tasks in the same file are toggled concurrently', async () => {
        const path = 'tasks.md';
        const lines = ['- [ ] Task A 🔁 every day 📅 2026-01-01', '- [ ] Task B'];

        const { tasksFile, getFileContent } = simulateFileInVault(path, lines);

        const edits = lines.map((line, index) => {
            const originalTask = Task.fromLine({
                line,
                taskLocation: new TaskLocation(tasksFile, index, 0, index, null),
                fallbackDate: null,
            })!;
            return { originalTask, newTasks: originalTask.toggleWithRecurrenceInUsersOrder() };
        });

        // Both reads capture the original contents before either edit resumes to write.
        await Promise.all(edits.map((edit) => replaceTaskWithTasks(edit)));

        const contents = await getFileContent();
        expect(contents).toMatchInlineSnapshot(`
          "- [ ] Task A 🔁 every day 📅 2026-01-02
          - [x] Task A 🔁 every day 📅 2026-01-01 ✅ 2026-12-14
          - [x] Task B ✅ 2026-12-14"
        `);
    });

    it('valid 2-task test', () => {
        const jsonFileName = 'single_task_valid_data.json';
        const taskLineToToggle = '- [ ] #task task 2';
        const expectedLineNumber = 5;
        testFindLineNumberOfTaskToToggle(jsonFileName, taskLineToToggle, expectedLineNumber);
    });

    // --------------------------------------------------------------------------------
    // Issue 688
    it('issue 688 - block referenced task', () => {
        const jsonFileName = '688_toggle_block_referenced_line_overwrites_wrong_line.json';
        const taskLineToToggle = '- [ ] #task task2b ^ca47c7';

        const expectedLineNumber = 8;
        testFindLineNumberOfTaskToToggle(jsonFileName, taskLineToToggle, expectedLineNumber);
    });

    // --------------------------------------------------------------------------------
    // Issue 1680
    it('issue 1680 - Cannot read properties of undefined', () => {
        const jsonFileName = '1680_task_line_number_past_end_of_file.json';
        const taskLineToToggle = '- [ ] #task Section 2/Task 2';

        const expectedLineNumber = 9;
        testFindLineNumberOfTaskToToggle(jsonFileName, taskLineToToggle, expectedLineNumber);
    });

    // --------------------------------------------------------------------------------
});
