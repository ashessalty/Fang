// Themes for Fang's terminal interface (pi-tui).
import chalk from 'chalk';

export const editorTheme = {
  borderColor: (text) => chalk.gray(text),
  selectList: {
    selectedPrefix: (text) => chalk.cyan(text),
    selectedText: (text) => chalk.bold(text),
    description: (text) => chalk.gray(text),
    scrollInfo: (text) => chalk.gray(text),
    noMatch: (text) => chalk.gray(text),
  },
};

export const markdownTheme = {
  heading: (text) => chalk.bold.magenta(text),
  link: (text) => chalk.cyan.underline(text),
  linkUrl: (text) => chalk.gray(text),
  code: (text) => chalk.yellow(text),
  codeBlock: (text) => chalk.green(text),
  codeBlockBorder: (text) => chalk.gray(text),
  quote: (text) => chalk.italic(text),
  quoteBorder: (text) => chalk.gray(text),
  hr: (text) => chalk.gray(text),
  listBullet: (text) => chalk.cyan(text),
  bold: (text) => chalk.bold(text),
  italic: (text) => chalk.italic(text),
  strikethrough: (text) => chalk.strikethrough(text),
  underline: (text) => chalk.underline(text),
};

export const accent = chalk.bold.magenta;
export const dim = chalk.gray;
export const ok = chalk.green;
export const warn = chalk.yellow;
export const err = chalk.red;
