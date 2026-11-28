import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RoutePlan } from '../src/client/Lobby';

describe('the revealed route map', () => {
  it.each([
    { current: 'H', position: { x: 22.3, y: 0, z: 38.4 } },
    // The player is still assigned to L while walking down its exit corridor.
    { current: 'L', position: { x: 18, y: 0, z: 46 } },
  ])('keeps the viewer at their room edge or corridor position: $current', ({ current, position }) => {
    const svg = renderToStaticMarkup(createElement(RoutePlan, {
      route: 'archive', discovered: ['L', 'H'], current,
      viewerPosition: position, viewerYaw: Math.PI / 2,
    }));
    expect(svg).toContain(`class="kf-map-position" transform="translate(${position.x} ${position.z}) rotate(-90)"`);
    expect(svg).not.toContain('translate(18 36)');
    expect(svg).not.toContain('translate(18 54)');
    // Undiscovered rooms remain hidden, even though their public geometry is known.
    expect(svg).not.toMatch(/>C<\/text>/);
  });

  it('does not invent a viewer position on a route selection preview', () => {
    const svg = renderToStaticMarkup(createElement(RoutePlan, { route: 'archive' }));
    expect(svg).not.toContain('kf-map-position');
  });
});
