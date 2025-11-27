import * as vscode from 'vscode';
import { CodeLocation } from './codeAnalyzer';

export class NavigationManager {
    private locations: CodeLocation[] = [];
    private currentStep: number = 0;
    private statusBarItem: vscode.StatusBarItem;
    private decorationType: vscode.TextEditorDecorationType;
    private inlineDecorationType: vscode.TextEditorDecorationType;
    private codeLensProvider: vscode.Disposable | undefined;
    private hoverProvider: vscode.Disposable | undefined;
    private currentQuestion: string = '';
    private currentDocument: vscode.TextDocument | undefined;
    private currentRange: vscode.Range | undefined;

    constructor(private context: vscode.ExtensionContext) {
        this.statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
        this.context.subscriptions.push(this.statusBarItem);

        const highlightColor = vscode.workspace.getConfiguration('xplainai').get<string>('highlightColor') || 'rgba(100, 150, 255, 0.3)';

        this.decorationType = vscode.window.createTextEditorDecorationType({
            backgroundColor: highlightColor,
            isWholeLine: true,
            borderRadius: '3px',
            overviewRulerColor: 'rgba(100, 150, 255, 0.8)',
            overviewRulerLane: vscode.OverviewRulerLane.Right
        });

        // Decoration for comment-style text above code
        this.inlineDecorationType = vscode.window.createTextEditorDecorationType({
            isWholeLine: true,
            before: {
                color: 'rgba(100, 150, 255, 0.85)',
                fontStyle: 'italic'
            }
        });
    }

    async startNavigation(locations: CodeLocation[], question: string) {
        this.locations = locations;
        this.currentStep = 0;
        this.currentQuestion = question;

        await this.showCurrentLocation();
        this.updateStatusBar();
    }

    async nextStep() {
        if (this.currentStep < this.locations.length - 1) {
            this.currentStep++;
            await this.showCurrentLocation();
            this.updateStatusBar();
        } else {
            // At last step - exit navigation
            vscode.window.showInformationMessage('Walkthrough complete! 🎉');
            this.exitNavigation();
        }
    }

    async previousStep() {
        if (this.currentStep > 0) {
            this.currentStep--;
            await this.showCurrentLocation();
            this.updateStatusBar();
        } else {
            vscode.window.showInformationMessage('You are at the first step.');
        }
    }

    exitNavigation() {
        this.clearDecorations();
        this.statusBarItem.hide();
        this.hoverProvider?.dispose();
        this.codeLensProvider?.dispose();
        this.locations = [];
        this.currentStep = 0;
        this.currentDocument = undefined;
        this.currentRange = undefined;
    }

    dispose() {
        this.exitNavigation();
        this.statusBarItem.dispose();
        this.decorationType.dispose();
        this.inlineDecorationType.dispose();
    }

    private async showCurrentLocation() {
        const location = this.locations[this.currentStep];

        if (!location) {
            return;
        }

        try {
            // Get workspace folder
            const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
            if (!workspaceFolder) {
                vscode.window.showErrorMessage('No workspace folder found.');
                return;
            }

            // Construct full file path
            const fullPath = vscode.Uri.joinPath(workspaceFolder.uri, location.filePath);

            // Open the file
            const document = await vscode.workspace.openTextDocument(fullPath);
            const editor = await vscode.window.showTextDocument(document);

            // Clear previous decorations
            this.clearDecorations();

            // Apply highlighting
            const startLine = Math.max(0, location.startLine - 1); // VS Code uses 0-indexed lines
            const endLine = Math.max(0, location.endLine - 1);

            const range = new vscode.Range(
                new vscode.Position(startLine, 0),
                new vscode.Position(endLine, Number.MAX_SAFE_INTEGER)
            );

            // Store for CodeLens provider
            this.currentDocument = document;
            this.currentRange = range;

            editor.setDecorations(this.decorationType, [range]);

            // Add inline explanation text above the code block (single line)
            const explanationText = `💡 Step ${this.currentStep + 1}/${this.locations.length}: ${location.explanation}`;

            // Place explanation on the line just above the highlighted code
            const explanationLine = startLine > 0 ? startLine - 1 : startLine;

            const inlineDecoration: vscode.DecorationOptions = {
                range: new vscode.Range(
                    new vscode.Position(explanationLine, 0),
                    new vscode.Position(explanationLine, 0)
                ),
                renderOptions: {
                    after: {
                        contentText: `  ${explanationText}`,
                        color: 'rgba(100, 150, 255, 0.9)',
                        fontStyle: 'italic'
                    }
                }
            };

            editor.setDecorations(this.inlineDecorationType, [inlineDecoration]);

            // Scroll to the location
            editor.revealRange(range, vscode.TextEditorRevealType.InCenter);

            // Setup hover provider for this location
            this.setupHoverProvider(document, range, location.explanation);

            // Setup CodeLens provider for navigation buttons
            this.setupCodeLensProvider();

            // Show inline message
            this.showInlineMessage(location);

        } catch (error) {
            const errorMsg = error instanceof Error ? error.message : 'Unknown error';
            vscode.window.showErrorMessage(`Failed to open location: ${errorMsg}`);
            console.error('Navigation error:', error);
        }
    }

    private setupHoverProvider(document: vscode.TextDocument, range: vscode.Range, explanation: string) {
        // Dispose previous hover provider
        this.hoverProvider?.dispose();

        this.hoverProvider = vscode.languages.registerHoverProvider(
            { pattern: document.uri.fsPath },
            {
                provideHover: (doc, position) => {
                    if (doc.uri.toString() === document.uri.toString() && range.contains(position)) {
                        const markdown = new vscode.MarkdownString();
                        markdown.appendMarkdown(`## 💡 xplainAI - Step ${this.currentStep + 1} of ${this.locations.length}\n\n`);
                        markdown.appendMarkdown(`**Question:** *${this.currentQuestion}*\n\n`);
                        markdown.appendMarkdown(`---\n\n`);
                        markdown.appendMarkdown(`### Explanation:\n\n`);
                        markdown.appendMarkdown(`${explanation}\n\n`);
                        markdown.appendMarkdown(`---\n\n`);
                        markdown.appendMarkdown(`**Navigation:** Hover over the CodeLens buttons above to navigate`);
                        markdown.isTrusted = true;
                        return new vscode.Hover(markdown);
                    }
                    return null;
                }
            }
        );
    }

    private showInlineMessage(location: CodeLocation) {
        const fileName = location.filePath.split('/').pop();
        const message = `Step ${this.currentStep + 1}/${this.locations.length}: ${fileName}\n\n${location.explanation}`;

        vscode.window.showInformationMessage(message, 'Next', 'Previous', 'Exit').then(action => {
            if (action === 'Next') {
                this.nextStep();
            } else if (action === 'Previous') {
                this.previousStep();
            } else if (action === 'Exit') {
                this.exitNavigation();
            }
        });
    }

    private updateStatusBar() {
        if (this.locations.length === 0) {
            this.statusBarItem.hide();
            return;
        }

        const location = this.locations[this.currentStep];
        const fileName = location.filePath.split('/').pop();

        this.statusBarItem.text = `$(map) xplainAI: Step ${this.currentStep + 1}/${this.locations.length} - ${fileName}`;
        this.statusBarItem.tooltip = `${location.explanation}\n\nCommands:\n- Next Step (${this.currentStep < this.locations.length - 1 ? 'available' : 'last step'})\n- Previous Step (${this.currentStep > 0 ? 'available' : 'first step'})\n- Exit Navigation`;
        this.statusBarItem.show();
    }

    private clearDecorations() {
        vscode.window.visibleTextEditors.forEach(editor => {
            editor.setDecorations(this.decorationType, []);
            editor.setDecorations(this.inlineDecorationType, []);
        });
    }

    private setupCodeLensProvider() {
        // Dispose previous provider
        this.codeLensProvider?.dispose();

        const self = this;

        this.codeLensProvider = vscode.languages.registerCodeLensProvider(
            { pattern: this.currentDocument?.uri.fsPath || '**/*' },
            {
                provideCodeLenses(document: vscode.TextDocument): vscode.CodeLens[] {
                    if (!self.currentRange || !self.currentDocument ||
                        document.uri.toString() !== self.currentDocument.uri.toString()) {
                        return [];
                    }

                    const lenses: vscode.CodeLens[] = [];
                    const line = self.currentRange.start.line;

                    // Previous button (if not first step)
                    if (self.currentStep > 0) {
                        lenses.push(new vscode.CodeLens(
                            new vscode.Range(line, 0, line, 0),
                            {
                                title: '← Previous',
                                command: 'xplainai.previousStep',
                                tooltip: 'Go to previous step'
                            }
                        ));
                    }

                    // Step indicator (not clickable)
                    lenses.push(new vscode.CodeLens(
                        new vscode.Range(line, 0, line, 0),
                        {
                            title: `💡 Step ${self.currentStep + 1}/${self.locations.length}`,
                            command: '',
                            tooltip: self.locations[self.currentStep]?.explanation || ''
                        }
                    ));

                    // Next button (if not last step)
                    if (self.currentStep < self.locations.length - 1) {
                        lenses.push(new vscode.CodeLens(
                            new vscode.Range(line, 0, line, 0),
                            {
                                title: 'Next →',
                                command: 'xplainai.nextStep',
                                tooltip: 'Go to next step'
                            }
                        ));
                    } else {
                        // Complete button on last step
                        lenses.push(new vscode.CodeLens(
                            new vscode.Range(line, 0, line, 0),
                            {
                                title: '✓ Complete',
                                command: 'xplainai.nextStep',
                                tooltip: 'Complete walkthrough'
                            }
                        ));
                    }

                    // Exit button
                    lenses.push(new vscode.CodeLens(
                        new vscode.Range(line, 0, line, 0),
                        {
                            title: '✕ Exit',
                            command: 'xplainai.exitNavigation',
                            tooltip: 'Exit navigation'
                        }
                    ));

                    return lenses;
                }
            }
        );
    }
}
