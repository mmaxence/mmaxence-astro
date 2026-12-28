import { defineCollection, z } from 'astro:content';

// `updated` is the day the facts in a piece last changed. It is only ever what the author
// wrote: never the build or commit time. z.date() (no coercion) makes an empty `updated:`
// or a quoted string fail the build, and the check below rejects a date before `date`.
const updated = z.date().optional();
const notBeforeDate = [
  (d: { date?: Date; updated?: Date }) => !d.updated || !d.date || d.updated >= d.date,
  { message: '`updated` is earlier than `date`', path: ['updated'] },
] as const;

const blog = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    date: z.coerce.date(),
    updated,
    draft: z.boolean().default(false),
    featured_image: z.string().optional(),
    featured: z.boolean().optional(),
    featured_order: z.number().optional(),
    credential: z.string().optional(),
    credentiallink: z.string().optional(),
    related_video: z.string().optional(),
    related_video_context: z.string().optional(),
    tags: z.array(z.string()).default([]),
  }).refine(...notBeforeDate),
});

const library = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    date: z.coerce.date().optional(),
    updated,
    draft: z.boolean().default(false),
    featured_image: z.string().optional(),
    author: z.string().optional(),
    book_author: z.string().optional(),
    book_category: z.string().optional(),
    book_year: z.string().optional(),
    amazon_link: z.string().optional(),
    categories: z.array(z.string()).optional(),
    tags: z.array(z.string()).optional(),
  }).refine(...notBeforeDate),
});

const deepdives = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    date: z.coerce.date(),
    updated,
    draft: z.boolean().default(false),
    featured_image: z.string().optional(),
    featured: z.boolean().optional(),
    featured_order: z.number().optional(),
    tags: z.array(z.string()).default([]),
  }).refine(...notBeforeDate),
});

export const collections = { blog, library, deepdives };

