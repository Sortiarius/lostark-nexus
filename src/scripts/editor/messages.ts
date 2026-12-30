/** What the editor and its preview send each other. Both are pages of this site. */

/** What is being written: an article, a class guide, or a smaller block such as a spec's shared notes. */
export type Kind = 'article' | 'build' | 'block';

/** The settings at the top of a file, by their name in the file. */
export type Front = Record<string, unknown>;

export interface PreviewState {
  type: 'state';
  /** Which document this is. */
  id: string;
  kind: Kind;
  front: Front;
  /** The MDX, exactly as it would be exported, without the frontmatter. */
  source: string;
  /** File name without extension. */
  fileId: string;
  /** Path of an image as written in the file → object URL. */
  images: Record<string, string>;
  /** Place in `source` of the block with the cursor. */
  active: number;
  /** Tags in the text whose icon the editor doesn't know yet. */
  mentions: string[];
}

/** How a tag in the text looks, by its source. */
export type MentionLooks = Record<string, { name: string; icon: string; color?: string }>;

export type PreviewMessage =
  /** Sent once the preview can draw. */
  | { type: 'ready' }
  | { type: 'failed' }
  | { type: 'mentions'; looks: MentionLooks }
  /** The file can't be read as MDX, which only hand-written code can cause. */
  | { type: 'problem'; message: string };
