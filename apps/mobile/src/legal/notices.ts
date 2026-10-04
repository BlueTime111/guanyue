export interface OpenSourceNotice {
  name: string;
  license: string;
  path: string;
  summary: string;
}

/** 随包字体和其它需要声明的开源组件。 */
export const OPEN_SOURCE_NOTICES: readonly OpenSourceNotice[] = [
  {
    name: 'Noto Serif SC',
    license: 'SIL Open Font License 1.1',
    path: 'assets/fonts/OFL.txt',
    summary: '思源宋体 Regular，只有一种字重。只用于作品名称和记录正文。',
  },
];
