import * as vscode from 'vscode';
import { NavigationManager } from './navigationManager';
import { CodeAnalyzer } from './codeAnalyzer';

let navigationManager: NavigationManager | undefined;

export function activate(context: vscode.ExtensionContext) {
    console.log('xplainAI extension is now active');

    const codeAnalyzer = new CodeAnalyzer();
    navigationManager = new NavigationManager(context);

    const navigateCommand = vscode.commands.registerCommand('xplainai.navigateCode', async () => {
        try {
            const apiKey = vscode.workspace.getConfiguration('xplainai').get<string>('anthropicApiKey');

            if (!apiKey) {
                const action = await vscode.window.showErrorMessage(
                    'Anthropic API key not configured. Please set your API key in settings.',
                    'Open Settings'
                );

                if (action === 'Open Settings') {
                    vscode.commands.executeCommand('workbench.action.openSettings', 'xplainai.anthropicApiKey');
                }
                return;
            }

            if (!vscode.workspace.workspaceFolders) {
                vscode.window.showErrorMessage('No workspace folder open. Please open a folder first.');
                return;
            }

            const question = await vscode.window.showInputBox({
                prompt: 'What code flow would you like to understand?',
                placeHolder: 'e.g., How is overtime pay calculated?',
                validateInput: (value) => {
                    return value.trim().length > 0 ? null : 'Please enter a question';
                }
            });

            if (!question) {
                return;
            }

            await vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: 'xplainAI',
                cancellable: false
            }, async (progress) => {
                const locations = await codeAnalyzer.analyzeCode(
                    question,
                    apiKey,
                    (message: string) => progress.report({ message })
                );

                if (locations.length === 0) {
                    vscode.window.showInformationMessage('No relevant code locations found for your question.');
                    return;
                }

                progress.report({ message: `🎯 Found ${locations.length} locations. Starting walkthrough...` });

                // Small delay to show the final message
                await new Promise(resolve => setTimeout(resolve, 500));

                navigationManager?.startNavigation(locations, question);
            });

        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            vscode.window.showErrorMessage(`xplainAI Error: ${errorMessage}`);
            console.error('xplainAI error:', error);
        }
    });

    const nextCommand = vscode.commands.registerCommand('xplainai.nextStep', () => {
        navigationManager?.nextStep();
    });

    const previousCommand = vscode.commands.registerCommand('xplainai.previousStep', () => {
        navigationManager?.previousStep();
    });

    const exitCommand = vscode.commands.registerCommand('xplainai.exitNavigation', () => {
        navigationManager?.exitNavigation();
    });

    context.subscriptions.push(navigateCommand, nextCommand, previousCommand, exitCommand);
}

export function deactivate() {
    navigationManager?.dispose();
}
