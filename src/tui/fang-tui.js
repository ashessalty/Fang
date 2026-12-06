// Fang terminal interface, built on pi-tui.
//
// Layout (alternate screen):
//   scrollable transcript  (banner, AI answers, command output)
//   editor                 (input, slash commands)
//   status bar             (connection, model, session)
//
// Slash commands: /help /status /plugins /clear /ai <text> /quit
// Plain text goes to Fang's AI agent.
import { exec } from 'child_process';
import { promisify } from 'util';
import {
  Editor,
  Key,
  Loader,
  Markdown,
  matchesKey,
  ProcessTerminal,
  ScrollView,
  Spacer,
  Text,
  TuiAltScreen,
  VStack,
  Container,
} from '@earendil-works/pi-tui';
import { askFang } from '../ai/fang-agent.js';
import { accent, dim, editorTheme, err, markdownTheme, ok, warn } from './theme.js';

const SESSION = 'tui';
const run = promisify(exec);

async function runShell(command) {
  try {
    const { stdout, stderr } = await run(command, { timeout: 60000, windowsHide: true });
    return [stdout, stderr].filter(Boolean).join('\n').trim() || '(no output)';
  } catch (error) {
    return `${error.stdout || ''}${error.stderr || ''}${error.message}`.trim();
  }
}

function statusLine() {
  const conn = global.conn;
  const number = conn?.user?.id?.split('@')[0] || conn?.user?.jid?.split('@')[0];
  const state = conn?.ws?.isOpen || conn?.user ? ok('connected') : warn('connecting');
  const model = `${global.aiProvider || 'openai'}/${global.aiModel || 'gpt-4o-mini'}`;
  const plugins = Object.keys(global.plugins || {}).length;
  return [
    accent('Fang'),
    state,
    number ? dim(`+${number}`) : '',
    dim(model),
    dim(`${plugins} plugins`),
    dim('Ctrl+C quit'),
  ]
    .filter(Boolean)
    .join(dim('  |  '));
}

export async function startTui() {
  const terminal = new ProcessTerminal();
  const tui = new TuiAltScreen(terminal);

  const transcript = new Container();
  const status = new Text('', 0, 0);
  const editor = new Editor(tui, editorTheme);
  const added = [];

  const addLine = (text) => {
    added.push(text);
    transcript.addChild(text);
    tui.requestRender();
  };

  const addMarkdown = (content) => {
    const md = new Markdown(content, 1, 0, markdownTheme);
    added.push(md);
    transcript.addChild(md);
    transcript.addChild(new Spacer(1));
    tui.requestRender();
  };

  const clearTranscript = () => {
    for (const child of added) transcript.removeChild(child);
    added.length = 0;
    tui.requestRender();
  };

  addLine(new Text(accent('Fang') + dim(' - WhatsApp AI agent terminal'), 0, 0));
  addLine(
    new Text(
      dim('Type a message to talk to Fang, or /help for commands.'),
      0,
      0,
    ),
  );
  addLine(new Spacer(1));

  const help = () =>
    addMarkdown(
      [
        '**Commands**',
        '- `/help` - this list',
        '- `/status` - connection, model and session info',
        '- `/plugins` - loaded plugins',
        '- `/clear` - clear the transcript',
        '- `/shell <command>` or `!<command>` - run a shell command',
        '- `/ai <text>` - ask Fang explicitly',
        '- `/quit` - leave the terminal',
        '',
        'Anything else is sent to Fang.',
      ].join('\n'),
    );

  const handle = async (raw) => {
    const text = raw.trim();
    if (!text) return;

    addLine(new Text(dim('> ') + text, 0, 0));

    if (text.startsWith('!')) {
      const output = await runShell(text.slice(1));
      addLine(new Text(dim(output), 0, 0));
      return;
    }

    if (text.startsWith('/')) {
      const [command, ...rest] = text.slice(1).split(/\s+/);
      switch (command.toLowerCase()) {
        case 'help':
          help();
          return;
        case 'status': {
          const conn = global.conn;
          addMarkdown(
            [
              '**Status**',
              `- Session: ${global.authFile || 'FangSession'}`,
              `- Connection: ${conn?.user ? 'connected' : 'connecting'}`,
              `- Number: ${conn?.user?.id?.split('@')[0] || 'not paired'}`,
              `- Model: ${global.aiProvider}/${global.aiModel}`,
              `- Plugins: ${Object.keys(global.plugins || {}).length}`,
              `- Started: ${new Date(global.timestamp?.start || Date.now()).toISOString()}`,
            ].join('\n'),
          );
          return;
        }
        case 'plugins': {
          const names = Object.keys(global.plugins || {}).sort();
          addMarkdown(
            `**Plugins (${names.length})**\n${names.map((n) => `- ${n}`).join('\n') || '- none'}`,
          );
          return;
        }
        case 'clear':
          clearTranscript();
          return;
        case 'quit':
        case 'exit':
          tui.stop();
          process.exit(0);
          return;
        case 'shell': {
          const command = rest.join(' ');
          if (!command) {
            addLine(new Text(err('Usage: /shell <command>'), 0, 0));
            return;
          }
          const output = await runShell(command);
          addLine(new Text(dim(output), 0, 0));
          return;
        }
        default:
          if (command.toLowerCase() !== 'ai') {
            addLine(new Text(err(`Unknown command: /${command}`), 0, 0));
            return;
          }
      }
    }

    const prompt = text.startsWith('/ai') ? text.replace(/^\/ai\s*/, '') : text;
    if (!prompt) return;

    const loader = new Loader(tui, (s) => accent(s), (s) => dim(s), 'Fang is thinking...');
    transcript.addChild(loader);
    tui.requestRender();
    loader.start();

    try {
      const answer = await askFang(SESSION, prompt);
      loader.stop();
      transcript.removeChild(loader);
      addMarkdown(answer || '_No response._');
    } catch (error) {
      loader.stop();
      transcript.removeChild(loader);
      addLine(new Text(err(`AI error: ${error?.message || error}`), 0, 0));
    }
  };

  editor.onSubmit = (value) => {
    editor.setValue?.('');
    handle(value).catch((error) => addLine(new Text(err(String(error)), 0, 0)));
  };

  tui.addInputListener((data) => {
    if (matchesKey(data, Key.ctrl('c'))) {
      tui.stop();
      process.exit(0);
    }
  });

  tui.setLayoutRoot(
    new VStack([
      {
        component: new ScrollView(transcript, { follow: 'end', primary: true, overscroll: 'chain' }),
        basis: 0,
        grow: 1,
        minSize: 1,
      },
      { component: editor, basis: 'auto', shrink: 1, minSize: 1 },
      { component: status, basis: 'auto', minSize: 1 },
    ]),
  );

  tui.setFocus(editor);
  tui.start();

  const timer = setInterval(() => {
    status.setText?.(statusLine());
    tui.requestRender();
  }, 2000);
  status.setText?.(statusLine());

  return tui;
}
