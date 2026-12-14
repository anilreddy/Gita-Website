import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import ButtonHarness from './__fixtures__/ButtonHarness.svelte';

describe('Button', () => {
  it('renders navigation as a semantic link and actions as buttons', () => {
    const { body } = render(ButtonHarness);

    expect(body).toMatch(/<a\b[^>]*href="\/en\/gita"[^>]*>[\s\S]*?Explore the Gita/);
    expect(body).toMatch(/<button\b[^>]*type="submit"[^>]*>[\s\S]*?Search/);
  });
});
