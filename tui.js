// Fang terminal interface entry point: `npm run tui`.
import './config.js';

try {
  const { startTui } = await import('./src/tui/fang-tui.js');
  await startTui();
} catch (error) {
  if (error?.code === 'ERR_MODULE_NOT_FOUND') {
    console.error('The terminal interface needs its dependencies installed (npm install).');
  } else {
    console.error('[ TUI ] failed to start:', error);
  }
  process.exit(1);
}
