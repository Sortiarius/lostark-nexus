/**
 * What each guide component is called in the editor, which settings it has and what goes inside it.
 * Settings that aren't listed still show up in the "Edit" dialog, under their name in the file, once a
 * block uses them. Add new components here.
 */
import type { Field } from './form';

export interface Block {
  label: string;
  fields: Field[];
  /** Setting shown on the block's card. */
  title?: string;
  /** Blocks its card has an "Add" button for. */
  children?: string[];
  /** Has room for text and any other blocks. */
  text?: boolean;
  /** MDX of a new one. */
  template: string;
}

const name = (label: string, suggest?: Field['suggest'], help?: string): Field => ({ name: 'name', label, type: 'text', suggest, help });
const ICON_HELP = 'Only needed when the icon found by name is wrong.';
const CORE_ICONS = ['Order', 'Chaos'].flatMap((type) =>
  ['Sun', 'Moon', 'Star'].map((slot) => ({ value: `cores/LOA_Core_${type}_${slot}.webp`, label: `${type} ${slot}` }))
);

export const BLOCKS: Record<string, Block> = {
  SkillGrid: {
    label: 'Skills',
    fields: [],
    children: ['SkillCard', 'ChaosSkillRow'],
    template: '<SkillGrid>\n  <SkillCard name="" level="Lvl 14" tripods="1-1-1" />\n</SkillGrid>',
  },
  SkillCard: {
    label: 'Skill card',
    title: 'name',
    text: true,
    fields: [
      name('Skill', 'skill'),
      { name: 'level', label: 'Level', type: 'text', placeholder: 'Lvl 14' },
      { name: 'tripods', label: 'Tripods', type: 'text', placeholder: '1-2-1', help: 'The option of each tier. Use X for none and (2|3) for a choice.' },
      { name: 'runes', label: 'Runes', type: 'lines', placeholder: 'Galewind@Epic', help: 'One per line: name@rarity.' },
      {
        name: 'tags',
        label: 'Tags',
        type: 'rows',
        columns: [
          { name: 'label', label: 'Tag', type: 'text' },
          { name: 'type', label: 'Color', type: 'select', options: ['damage', 'synergy', 'meter', 'counter', 'weakpoint', 'stagger', 'utility'].map((value) => ({ value, label: value })) },
        ],
      },
      { name: 'icon', label: 'Icon', type: 'text', help: ICON_HELP, extra: true },
    ],
    template: '<SkillCard name="" level="Lvl 14" tripods="1-1-1" />',
  },
  ChaosSkillRow: { label: 'Awakening and T-Skill row', fields: [], children: ['ChaosSkill'], template: '<ChaosSkillRow>\n  <ChaosSkill name="" type="Awakening" />\n</ChaosSkillRow>' },
  ChaosSkill: {
    label: 'Awakening or T-Skill',
    title: 'name',
    fields: [name('Skill', 'skill'), { name: 'type', label: 'Type', type: 'select', options: ['Awakening', 'T-Skill'].map((value) => ({ value, label: value })) }],
    template: '<ChaosSkill name="" type="Awakening" />',
  },
  ArkGrid: {
    label: 'Ark Passive tree',
    fields: [],
    children: ['ArkColumn'],
    template: ['<ArkGrid>', ...['Evolution', 'Enlightenment', 'Leap'].map((title) => `  <ArkColumn title="${title}">\n    <ArkRow>\n      <ArkItem label="" value="1/1" />\n    </ArkRow>\n  </ArkColumn>`), '</ArkGrid>'].join('\n'),
  },
  ArkColumn: {
    label: 'Column',
    title: 'title',
    fields: [{ name: 'title', label: 'Heading', type: 'text' }],
    children: ['ArkRow'],
    template: '<ArkColumn title="">\n  <ArkRow>\n    <ArkItem label="" value="1/1" />\n  </ArkRow>\n</ArkColumn>',
  },
  ArkRow: {
    label: 'Row',
    fields: [{ name: 'single', label: 'Only one node wide', type: 'check' }],
    children: ['ArkItem'],
    template: '<ArkRow>\n  <ArkItem label="" value="1/1" />\n</ArkRow>',
  },
  ArkItem: {
    label: 'Node',
    title: 'label',
    fields: [
      { name: 'label', label: 'Node', type: 'text', suggest: 'passive' },
      { name: 'value', label: 'Points', type: 'text', placeholder: '3/3' },
      { name: 'class', label: 'Class', type: 'text', suggest: 'class', help: 'Only needed when several classes have a node with this name.' },
      { name: 'icon', label: 'Icon', type: 'text', help: ICON_HELP, extra: true },
    ],
    template: '<ArkItem label="" value="1/1" />',
  },
  Engravings: {
    label: 'Engravings',
    title: 'engravings',
    fields: [
      { name: 'engravings', label: 'Engravings', type: 'lines', suggest: 'engraving', help: 'One per line.' },
      { name: 'core', label: 'These are the core engravings', type: 'check' },
    ],
    template: "<Engravings core engravings={['Grudge', 'Adrenaline']} />",
  },
  GemRow: {
    label: 'Gems',
    title: 'title',
    text: true,
    fields: [
      { name: 'title', label: 'Title', type: 'text' },
      { name: 'type', label: 'Gem', type: 'select', options: [{ value: 'dmg', label: 'Damage' }, { value: 'cdr', label: 'Cooldown' }] },
      {
        name: 'steps',
        label: 'Skills, most important first',
        type: 'rows',
        simple: 'skill',
        columns: [
          { name: 'skill', label: 'Skill', type: 'text', suggest: 'skill' },
          { name: 'sep', label: 'Sign before it', type: 'text', placeholder: '>' },
        ],
      },
    ],
    template: '<GemRow type="dmg" title="Damage Gems" steps={[]} />',
  },
  ArkCores: {
    label: 'Ark Grid cores',
    title: 'cores',
    text: true,
    fields: [
      { name: 'tabs', label: 'Column headings', type: 'lines' },
      {
        name: 'cores',
        label: 'Cores',
        type: 'rows',
        columns: [
          { name: 'label', label: 'Core', type: 'text', suggest: 'core' },
          { name: 'icon', label: 'Slot', type: 'select', options: CORE_ICONS },
        ],
      },
      { name: 'grade', label: 'Grade', type: 'select', options: [{ value: 'ancient', label: 'Ancient' }, { value: 'relic', label: 'Relic' }], extra: true },
    ],
    template: `<ArkCores\n  tabs={['Sun', 'Moon', 'Star']}\n  cores={[\n${CORE_ICONS.slice(0, 3).map(({ value }) => `    { icon: '${value}', label: '' },`).join('\n')}\n  ]}\n/>`,
  },
  SynergyBox: {
    label: 'Synergy',
    title: 'label',
    text: true,
    fields: [
      { name: 'label', label: 'Synergy', type: 'text' },
      { name: 'type', label: 'Type', type: 'text', placeholder: 'Consistent Synergy' },
      {
        name: 'skills',
        label: 'Skills that apply it',
        type: 'rows',
        columns: [
          { name: 'icon', label: 'Skill', type: 'text', suggest: 'skill' },
          { name: 'name', label: 'Shown name', type: 'text' },
          { name: 'duration', label: 'Duration', type: 'text', placeholder: '6s' },
        ],
      },
      { name: 'icon', label: 'Icon', type: 'text', help: 'A skill name or an image path.' },
    ],
    template: '<SynergyBox label="Crit Rate Increase" type="Consistent Synergy" skills={[]} />',
  },
  Rotation: { label: 'Rotation', fields: [], children: ['RotationCard'], template: '<Rotation>\n  <RotationCard phase="Opener" steps={[]} />\n</Rotation>' },
  RotationCard: {
    label: 'Rotation steps',
    title: 'phase',
    text: true,
    fields: [
      { name: 'phase', label: 'Name', type: 'text' },
      { name: 'desc', label: 'Short description', type: 'text' },
      {
        name: 'steps',
        label: 'Steps in order',
        type: 'rows',
        simple: 'skill',
        help: 'Fill in a skill or an item for each step.',
        columns: [
          { name: 'skill', label: 'Skill', type: 'text', suggest: 'skill' },
          { name: 'item', label: 'or item', type: 'text' },
          { name: 'sep', label: 'Sign before it', type: 'text', placeholder: '>' },
        ],
      },
      { name: 'highlight', label: 'Highlighted step', type: 'text', placeholder: 'last', help: 'Its position, counted from 0, or “last”.' },
    ],
    template: '<RotationCard phase="Opener" steps={[]} />',
  },
  DpsDistribution: {
    label: 'Damage chart',
    title: 'data',
    fields: [
      {
        name: 'data',
        label: 'Skills',
        type: 'rows',
        columns: [
          { name: 'label', label: 'Skill', type: 'text', suggest: 'skill' },
          { name: 'value', label: 'Damage in %', type: 'number' },
          { name: 'color', label: 'Color', type: 'color' },
        ],
      },
      { name: 'note', label: 'Note below the chart', type: 'text' },
      { name: 'height', label: 'Height in pixels', type: 'number', extra: true },
    ],
    template: "<DpsDistribution\n  data={[\n    { label: 'First skill', value: 60, color: '#d9652b' },\n    { label: 'Second skill', value: 40, color: '#3f7fd0' },\n  ]}\n/>",
  },
  Faq: { label: 'Questions and answers', fields: [], children: ['FaqItem'], template: '<Faq>\n  <FaqItem>\n    <FaqQuestion>Question</FaqQuestion>\n    <FaqAnswer>Answer</FaqAnswer>\n  </FaqItem>\n</Faq>' },
  FaqItem: { label: 'Question and answer', fields: [], template: '<FaqItem>\n  <FaqQuestion>Question</FaqQuestion>\n  <FaqAnswer>Answer</FaqAnswer>\n</FaqItem>' },
  FaqQuestion: { label: 'Question', fields: [], text: true, template: '<FaqQuestion>Question</FaqQuestion>' },
  FaqAnswer: { label: 'Answer', fields: [], text: true, template: '<FaqAnswer>Answer</FaqAnswer>' },
  SkillCodes: { label: 'Skill codes', fields: [{ name: 'label', label: 'Button text', type: 'text' }], children: ['SkillCode'], text: true, template: '<SkillCodes>\n  <SkillCode title="Standard Build" skill="" code="" />\n</SkillCodes>' },
  SkillCode: {
    label: 'Skill code',
    title: 'title',
    text: true,
    fields: [
      { name: 'title', label: 'Name', type: 'text' },
      { name: 'skill', label: 'Skill shown on it', type: 'text', suggest: 'skill' },
      { name: 'code', label: 'Code copied from the game', type: 'long' },
    ],
    template: '<SkillCode title="Standard Build" skill="" code="" />',
  },
  Tabs: {
    label: 'Tabs',
    fields: [
      { name: 'variant', label: 'Look', type: 'select', options: [{ value: 'tabs', label: 'Underlined' }, { value: 'pills', label: 'Rounded buttons' }] },
      { name: 'tabs', label: 'Tabs', type: 'rows', columns: [{ name: 'label', label: 'Name', type: 'text' }, { name: 'active', label: 'Open first', type: 'check' }] },
    ],
    template: "<Tabs variant=\"pills\" tabs={[{ id: 'tab-1', label: 'First', active: true }, { id: 'tab-2', label: 'Second' }]}>\n  <Panel id=\"tab-1\" active>\n\n  First tab\n\n  </Panel>\n  <Panel id=\"tab-2\">\n\n  Second tab\n\n  </Panel>\n</Tabs>",
  },
  TabBox: {
    label: 'Tab box',
    fields: [
      { name: 'tabs', label: 'Tabs', type: 'rows', columns: [{ name: 'label', label: 'Name', type: 'text' }, { name: 'active', label: 'Open first', type: 'check' }] },
      { name: 'sync', label: 'Group', type: 'text', help: 'Boxes with the same group switch together.' },
    ],
    template: "<TabBox tabs={[{ id: 'box-1', label: 'First', active: true }]}>\n  <Panel id=\"box-1\" active>\n\n  First tab\n\n  </Panel>\n</TabBox>",
  },
  Panel: { label: 'Tab', title: 'id', text: true, fields: [], template: '<Panel id="">\n\nText\n\n</Panel>' },
  Resources: { label: 'Useful links', fields: [], children: ['Resource'], template: '<Resources>\n  <Resource href="https://" label="Name" />\n</Resources>' },
  Resource: {
    label: 'Link',
    title: 'label',
    fields: [
      { name: 'label', label: 'Name', type: 'text' },
      { name: 'href', label: 'Web address', type: 'text' },
      { name: 'notes', label: 'More links after it', type: 'rows', columns: [{ name: 'prefix', label: 'Text before', type: 'text' }, { name: 'label', label: 'Name', type: 'text' }, { name: 'href', label: 'Web address', type: 'text' }] },
    ],
    template: '<Resource href="https://" label="Name" />',
  },
  Footnote: { label: 'Footnote', fields: [], text: true, template: '<Footnote>\n\nFootnote\n\n</Footnote>' },
  Box: { label: 'Box', fields: [], text: true, template: '<Box>\n\nText\n\n</Box>' },
  ArcanaGrid: { label: 'Arcana cards', fields: [], children: ['ArcanaCard'], template: '<ArcanaGrid>\n  <ArcanaCard name="Emperor" />\n</ArcanaGrid>' },
  ArcanaCard: { label: 'Arcana card', title: 'name', fields: [name('Card'), { name: 'effect', label: 'Effect text', type: 'long', help: 'Leave empty for the text from the game.' }], template: '<ArcanaCard name="Emperor" />' },
  TierList: { label: 'Tier list', fields: [], children: ['Tier'], template: '<TierList>\n  <Tier name="S">\n    <TierClass name="" />\n  </Tier>\n</TierList>' },
  Tier: { label: 'Tier', title: 'name', fields: [name('Name'), { name: 'color', label: 'Color', type: 'color', extra: true }], children: ['TierClass'], template: '<Tier name="A">\n  <TierClass name="" />\n</Tier>' },
  TierClass: {
    label: 'Class',
    title: 'name',
    fields: [
      name('Class', 'class'),
      { name: 'spec', label: 'Specialization', type: 'text' },
      ...['difficulty', 'ceiling', 'popularity'].map((key): Field => ({ name: key, label: key[0].toUpperCase() + key.slice(1), type: 'number', help: 'From 0 to 10.' })),
    ],
    template: '<TierClass name="" />',
  },
  Photo: {
    label: 'Styled image',
    title: 'caption',
    fields: [
      { name: 'src', label: 'Image', type: 'image' },
      { name: 'caption', label: 'Caption', type: 'text' },
      { name: 'width', label: 'Width', type: 'text', placeholder: '50%' },
      { name: 'align', label: 'Position', type: 'select', options: ['left', 'center', 'right'].map((value) => ({ value, label: value })) },
    ],
    template: '<Photo src="" />',
  },
  FileTree: { label: 'Folder tree', title: 'root', fields: [{ name: 'root', label: 'Top folder', type: 'text' }], text: true, template: '<FileTree root="src" />' },
  TreeItem: { label: 'Folder', title: 'name', fields: [name('Name')], text: true, template: '<TreeItem name="folder" />' },
  ArkSpecCores: { label: 'Cores of every class', fields: [], template: '<ArkSpecCores />' },
  AstrogemCutter: { label: 'Astrogem simulator', fields: [], template: '<AstrogemCutter />' },

  // Not cards, but edited with the same dialog.
  Reveal: {
    label: 'Fold-out',
    fields: [
      { name: 'variant', label: 'Look', type: 'select', options: [{ value: 'note', label: 'Note' }, { value: 'faq', label: 'Question' }] },
      { name: 'open', label: 'Open from the start', type: 'check' },
    ],
    template: '<Reveal title="Click to show" />',
  },
  Table: {
    label: 'Table',
    fields: [
      { name: 'title', label: 'Title', type: 'text' },
      { name: 'maxWidth', label: 'Width', type: 'text', placeholder: '600px', help: 'Leave empty for the full width.' },
      { name: 'center', label: 'Center the table', type: 'check' },
      { name: 'labelWidth', label: 'Width of the label column', type: 'text', placeholder: '140px', extra: true },
    ],
    template: '<Table />',
  },
  TableColumn: { label: 'Column', fields: [{ name: 'width', label: 'Width', type: 'text', placeholder: '200px', help: 'Pixels, percent, or a share such as 2fr.' }], template: '<TableColumn />' },
  TableCell: { label: 'Cell', fields: [{ name: 'shaded', label: 'Darker background', type: 'check' }, { name: 'expand', label: 'Fill the whole row', type: 'check' }], template: '<TableCell />' },
  Section: { label: 'Section heading', fields: [{ name: 'icon', label: 'Icon', type: 'text', help: 'The name of a class, skill, engraving, core, item or map icon.' }], template: '' },
  Skill: { label: 'Skill', fields: [name('Skill', 'skill'), { name: 'label', label: 'Shown text', type: 'text' }], template: '' },
  Item: { label: 'Item', fields: [name('Item'), { name: 'label', label: 'Shown text', type: 'text' }, { name: 'grade', label: 'Rarity', type: 'text', placeholder: 'Epic' }], template: '' },
  Core: { label: 'Core', fields: [name('Core', 'core')], template: '' },
  Engraving: { label: 'Engraving', fields: [name('Engraving', 'engraving')], template: '' },
  ArkPassive: { label: 'Ark Passive', fields: [name('Node', 'passive'), { name: 'value', label: 'Points', type: 'text', placeholder: '3/3' }, { name: 'class', label: 'Class', type: 'text', suggest: 'class' }], template: '' },
  Tripod: { label: 'Tripod', fields: [{ name: 'skill', label: 'Skill', type: 'text', suggest: 'skill' }, name('Tripod', 'tripod')], template: '' },
  Class: { label: 'Class', fields: [name('Class', 'class')], template: '' },
  Icon: { label: 'Map icon', fields: [name('Icon', 'icon'), { name: 'label', label: 'Shown text', type: 'text' }], template: '' },
  ArticleLink: { label: 'Article link', fields: [{ name: 'path', label: 'Address of the article', type: 'text' }], template: '' },
};
BLOCKS.Sub = BLOCKS.Section;

/** The "Guide block" menu, in the order guides use them. */
export const MENU: { heading: string; blocks: string[] }[] = [
  { heading: 'Build', blocks: ['SynergyBox', 'ArkGrid', 'Engravings', 'SkillGrid', 'GemRow', 'ArkCores', 'SkillCodes'] },
  { heading: 'Gameplay', blocks: ['Rotation', 'DpsDistribution'] },
  { heading: 'Page', blocks: ['Faq', 'Resources', 'Tabs', 'Footnote', 'ArcanaGrid', 'TierList'] },
];

/** A new class guide, with the sections most guides have. */
export const GUIDE_TEMPLATE = `<Section id="overview" title="Overview">

Why play this build?

</Section>

<Section id="synergy" title="Synergy">
${BLOCKS.SynergyBox.template}
</Section>

<Section id="ark-passives" title="Ark Passives">
${BLOCKS.ArkGrid.template}
</Section>

<Section id="engravings" title="Engravings">
${BLOCKS.Engravings.template}
</Section>

<Section id="skills" title="Skills">
${BLOCKS.SkillGrid.template}
</Section>

<Section id="gems" title="Gems">
${BLOCKS.GemRow.template}
</Section>

<Section id="ark-grid" title="Ark Grid">
${BLOCKS.ArkCores.template}
</Section>

<Section id="rotation" title="Rotation">
${BLOCKS.Rotation.template}
</Section>

<Section id="faq" title="FAQ">
${BLOCKS.Faq.template}
</Section>
`;

export const ARTICLE_TEMPLATE = '<Section id="introduction" title="Introduction">\n</Section>\n';
