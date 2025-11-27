import * as vscode from 'vscode';
import * as path from 'path';

export class WorkspaceScanner {
    private readonly SUPPORTED_EXTENSIONS = ['.js', '.ts', '.jsx', '.tsx', '.py', '.php'];
    private readonly MAX_FILE_SIZE = 1024 * 1024; // 1MB
    private readonly MAX_FILES_TO_SCAN = 50;

    async scanWorkspace(query: string): Promise<Array<{path: string, content: string}>> {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
        if (!workspaceFolder) {
            return [];
        }

        try {
            // Find files using VS Code's file search
            const files = await this.findRelevantFiles(query, workspaceFolder);

            // Read and filter files
            const filesWithContent: Array<{path: string, content: string}> = [];

            for (const file of files.slice(0, this.MAX_FILES_TO_SCAN)) {
                try {
                    const content = await this.readFileContent(file);

                    if (content && this.isRelevantContent(content, query)) {
                        const relativePath = vscode.workspace.asRelativePath(file.fsPath);
                        filesWithContent.push({
                            path: relativePath,
                            content: this.addLineNumbers(content)
                        });
                    }
                } catch (error) {
                    console.error(`Error reading file ${file.fsPath}:`, error);
                }
            }

            // Sort by relevance (simple keyword matching score)
            filesWithContent.sort((a, b) => {
                const scoreA = this.calculateRelevanceScore(a.content, query);
                const scoreB = this.calculateRelevanceScore(b.content, query);
                return scoreB - scoreA;
            });

            // Return top 10 most relevant files
            return filesWithContent.slice(0, 10);

        } catch (error) {
            console.error('Workspace scan error:', error);
            return [];
        }
    }

    private async findRelevantFiles(query: string, workspaceFolder: vscode.WorkspaceFolder): Promise<vscode.Uri[]> {
        const pattern = `**/*{${this.SUPPORTED_EXTENSIONS.join(',')}}`;

        const files = await vscode.workspace.findFiles(
            pattern,
            '**/node_modules/**,**/.git/**,**/dist/**,**/build/**,**/out/**,**/__pycache__/**,**/vendor/**'
        );

        return files;
    }

    private async readFileContent(uri: vscode.Uri): Promise<string | null> {
        try {
            const stat = await vscode.workspace.fs.stat(uri);

            if (stat.size > this.MAX_FILE_SIZE) {
                return null;
            }

            const content = await vscode.workspace.fs.readFile(uri);
            return Buffer.from(content).toString('utf8');

        } catch (error) {
            return null;
        }
    }

    private isRelevantContent(content: string, query: string): boolean {
        const contentLower = content.toLowerCase();
        const queryWords = query.toLowerCase().split(/\s+/);

        // File must contain at least one query word
        return queryWords.some(word => contentLower.includes(word));
    }

    private calculateRelevanceScore(content: string, query: string): number {
        const contentLower = content.toLowerCase();
        const queryWords = query.toLowerCase().split(/\s+/);

        let score = 0;

        for (const word of queryWords) {
            // Count occurrences of each query word
            const matches = contentLower.split(word).length - 1;
            score += matches;
        }

        return score;
    }

    private addLineNumbers(content: string): string {
        const lines = content.split('\n');
        return lines.map((line, index) => `${index + 1}: ${line}`).join('\n');
    }
}
