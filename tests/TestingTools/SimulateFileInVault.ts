import type { MetadataCache, Vault, Workspace } from 'obsidian';
import { initializeFile } from 'Obsidian/File';
import { createTFile } from '../__mocks__/obsidian';
import { createTestTasksFile } from './TasksFileHelpers';

/**
 * Limitation: there is one top level task per line in file.
 *
 * @param path
 * @param lines
 */
export function simulateFileInVault(path: string, lines: string[]) {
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
    const getFileContent = () => Promise.resolve(contents);
    const vault: Pick<Vault, 'getFileByPath' | 'read' | 'modify' | 'process'> = {
        getFileByPath: () => file,
        read: getFileContent,
        modify: (_file, updatedContents) => {
            contents = updatedContents;
            return Promise.resolve();
        },
        process: (_file, update) => {
            contents = update(contents);
            return Promise.resolve(contents);
        },
    };
    initializeFile({
        vault: vault as Vault,
        metadataCache: { getFileCache: () => ({ listItems }) } as unknown as MetadataCache,
        workspace: {} as Workspace,
    });
    return { tasksFile, getFileContent };
}
