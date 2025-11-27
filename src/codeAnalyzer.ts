import * as vscode from 'vscode';
import Anthropic from '@anthropic-ai/sdk';
import { WorkspaceScanner } from './workspaceScanner';

export interface CodeLocation {
    filePath: string;
    startLine: number;
    endLine: number;
    explanation: string;
    codeSnippet: string;
}

export class CodeAnalyzer {
    private scanner: WorkspaceScanner;

    constructor() {
        this.scanner = new WorkspaceScanner();
    }

    async analyzeCode(
        question: string,
        apiKey: string,
        progressCallback?: (message: string) => void
    ): Promise<CodeLocation[]> {
        try {
            // Scan workspace for relevant files
            progressCallback?.('🔍 Scanning workspace files...');
            await this.delay(300);

            const relevantFiles = await this.scanner.scanWorkspace(question);

            if (relevantFiles.length === 0) {
                return [];
            }

            progressCallback?.(`📄 Found ${relevantFiles.length} relevant files`);
            await this.delay(400);

            progressCallback?.('📝 Preparing code context...');
            await this.delay(300);

            // Use Claude to analyze the code
            const anthropic = new Anthropic({ apiKey });

            const config = vscode.workspace.getConfiguration('xplainai');
            const maxLocations = config.get<number>('maxLocations') || 5;
            const modelName = config.get<string>('modelName') || 'claude-3-5-sonnet-20241022';

            progressCallback?.('🤖 AI is analyzing your code...');
            const prompt = this.buildAnalysisPrompt(question, relevantFiles, maxLocations);

            // Show thinking messages during API call
            const thinkingInterval = this.startThinkingAnimation(progressCallback);

            const message = await anthropic.messages.create({
                model: modelName,
                max_tokens: 4096,
                messages: [{
                    role: 'user',
                    content: prompt
                }]
            });

            clearInterval(thinkingInterval);

            progressCallback?.('✨ Processing results...');
            await this.delay(300);

            const responseText = message.content[0].type === 'text' ? message.content[0].text : '';

            progressCallback?.('🎯 Identifying key locations...');
            const result = this.parseResponse(responseText);

            await this.delay(200);

            return result;

        } catch (error) {
            console.error('Analysis error:', error);
            throw new Error(`Failed to analyze code: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }

    private delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    private startThinkingAnimation(progressCallback?: (message: string) => void): NodeJS.Timeout {
        const messages = [
            '🤖 AI is analyzing your code...',
            '🧠 Understanding code patterns...',
            '🔍 Identifying key locations...',
            '💭 Connecting the dots...',
            '⚡ Almost there...'
        ];
        let index = 0;

        return setInterval(() => {
            progressCallback?.(messages[index % messages.length]);
            index++;
        }, 2000);
    }

    private buildAnalysisPrompt(question: string, files: Array<{path: string, content: string}>, maxLocations: number): string {
        const filesContent = files.map(f =>
            `File: ${f.path}\n${'='.repeat(80)}\n${f.content}\n\n`
        ).join('');

        return `You are a code analysis assistant. A developer wants to understand: "${question}"

I'm providing you with relevant code files from their workspace. Please identify the ${maxLocations} most important code locations that answer this question.

${filesContent}

For each location, provide:
1. The file path (exactly as shown above)
2. The start and end line numbers for the relevant code section
3. A brief explanation (2-3 sentences) of what this code does and how it relates to the question
4. The actual code snippet

Format your response as JSON array with this structure:
[
  {
    "filePath": "exact/path/from/above.ts",
    "startLine": 10,
    "endLine": 25,
    "explanation": "This function calculates...",
    "codeSnippet": "actual code here"
  }
]

IMPORTANT:
- Return ONLY the JSON array, no other text
- Use exact file paths as provided
- Line numbers should be 1-indexed
- Order locations logically (e.g., data flow from start to end)
- Include only the most relevant locations (up to ${maxLocations})`;
    }

    private parseResponse(response: string): CodeLocation[] {
        try {
            // Extract JSON from response (in case there's extra text)
            const jsonMatch = response.match(/\[[\s\S]*\]/);
            if (!jsonMatch) {
                console.error('No JSON array found in response:', response);
                return [];
            }

            const locations = JSON.parse(jsonMatch[0]) as CodeLocation[];

            // Validate and normalize the locations
            return locations.filter(loc => {
                return loc.filePath &&
                       typeof loc.startLine === 'number' &&
                       typeof loc.endLine === 'number' &&
                       loc.explanation &&
                       loc.startLine > 0 &&
                       loc.endLine >= loc.startLine;
            });

        } catch (error) {
            console.error('Failed to parse response:', error);
            console.error('Response was:', response);
            return [];
        }
    }
}
