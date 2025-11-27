# xplainAI

AI-powered code navigation and understanding for VS Code. Let Claude guide you through complex code flows with step-by-step walkthroughs.

![Demo](images/xplainAI.gif)

## Features

- **AI-Guided Navigation**: Ask questions about your codebase and get guided through relevant code locations
- **Smart Analysis**: Uses Claude AI to identify and explain key code sections
- **Visual Highlights**: Color-coded highlighting of relevant code with inline explanations
- **Step-by-Step Flow**: Navigate through code locations with Next/Previous controls
- **Hover Explanations**: Hover over highlighted code to see detailed explanations
- **Multi-Language Support**: Works with JavaScript, TypeScript, Python, and PHP


### 1. Configure API Key

1. Get your Anthropic API key from [https://console.anthropic.com/](https://console.anthropic.com/)
2. Open VS Code Settings (`Ctrl+,` or `Cmd+,`)
3. Search for "xplainai"
4. Enter your API key in the "Anthropic Api Key" field

### 3. Use the Extension

1. Open a workspace/folder with code
2. Press `Ctrl+Shift+P` (or `Cmd+Shift+P` on Mac)
3. Type "Navigate Code with AI" and select the command
4. Enter your question (e.g., "How is user authentication handled?")
5. Wait for analysis to complete
6. Use the navigation controls to explore the code:
   - Click "Next" or "Previous" in the popup messages
   - Use commands: `xplainAI: Next Step` and `xplainAI: Previous Step`
   - Check the status bar for current progress


## Configuration

| Setting | Description | Default |
|---------|-------------|---------|
| `xplainai.anthropicApiKey` | Your Anthropic API key | `""` |
| `xplainai.maxLocations` | Maximum number of code locations to find (3-10) | `5` |
| `xplainai.highlightColor` | Color for highlighting code (CSS format) | `rgba(100, 150, 255, 0.3)` |


## Limitations

- Single workspace support only
- Maximum file size: 1MB per file
- Scans up to 50 files per query
- Requires active internet connection for AI analysis
- API usage is billed by Anthropic


## Privacy & Security

- Your API key is stored locally in VS Code settings
- Code is sent to Anthropic's API for analysis
- No code is stored or logged by this extension
- Review Anthropic's privacy policy for API data handling

## License

MIT