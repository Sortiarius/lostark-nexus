import type { ShowcaseClass } from '../showcase';

/** What the browser needs to know about a class; all text is already in the page. */
export interface ClientClass {
  id: string;
  title: string;
  accent: string;
  particles: string;
  art?: string;
  emblem: string;
  focus: ShowcaseClass['focus'];
  adjust: ShowcaseClass['adjust'];
  specs: ClientSpec[];
}

export interface ClientSpec {
  id: string;
  label: string;
  video?: string;
  defaultBuild?: string;
  builds: { id: string; label: string; href: string; video?: string }[];
}

/** Clip of a spec as it is first shown: its default build's, or its own. */
export function defaultVideo(spec?: Pick<ClientSpec, 'video' | 'defaultBuild' | 'builds'>): string | undefined {
  return spec?.builds.find((build) => build.id === spec.defaultBuild)?.video ?? spec?.video;
}

export function toClientClass(cls: ShowcaseClass): ClientClass {
  const { id, title, accent, particles, art, emblem, focus, adjust } = cls;
  return {
    id,
    title,
    accent,
    particles,
    art,
    emblem,
    focus,
    adjust,
    specs: cls.specs.map((spec) => ({
      id: spec.id,
      label: spec.label,
      video: spec.video,
      defaultBuild: spec.defaultBuild,
      builds: spec.builds.map((build) => ({
        id: build.id,
        label: build.label,
        href: build.href,
        video: build.video,
      })),
    })),
  };
}
