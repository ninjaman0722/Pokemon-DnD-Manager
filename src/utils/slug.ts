/** "Ice Beam" -> "ice-beam" */
export const slugify = (name: string) => name.toLowerCase().trim().replace(/\s+/g, '-');

/** "ice-beam" -> "Ice Beam" */
export const titleCase = (slug: string) =>
  slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
