import { error } from '@sveltejs/kit';
import { getWisdomTopic } from '$lib/data/topics';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
  const topic = getWisdomTopic(params.topic);
  if (!topic) error(404, 'Wisdom topic not found.');
  return { topic };
};
