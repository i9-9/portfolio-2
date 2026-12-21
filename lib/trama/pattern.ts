/** Campo animado de la trama (6 patrones, 0..5). Lo comparten Información y el loader. */
export const tramaPatternGlsl = /* glsl */ `
  float pattern(vec2 p, float type, float t) {
    vec2 c = vec2(0.5);
    float d = length(p - c);
    if (type < 0.5) {
      // Interferencia de dos fuentes
      float d1 = length(p - vec2(0.3, 0.35));
      float d2 = length(p - vec2(0.7, 0.65));
      return (sin(d1 * 18.0 - t * 1.8) + sin(d2 * 18.0 - t * 1.5)) * 0.5;
    } else if (type < 1.5) {
      return (sin(p.y * 12.0 + t * 1.5) + sin(p.y * 8.0 + p.x * 4.0 + t * 1.2) * 0.7
        + sin(p.y * 15.0 + p.x * 2.0 - t * 2.0) * 0.5) / 2.2;
    } else if (type < 2.5) {
      float curve = sin(p.x * 10.0 + t * 1.5);
      float flow = sin((p.y + curve * 0.2) * 12.0 - t * 1.8);
      return (flow + cos(p.x * 6.0 + p.y * 3.0 + t) * 0.6) / 1.6;
    } else if (type < 3.5) {
      return sin(d * 25.0 - t * 2.0) + sin(d * 10.0 + t * 1.2) * 0.3;
    } else if (type < 4.5) {
      return (sin((p.x + p.y) * 12.0 - t * 1.5) + sin((p.x - p.y) * 10.0 + t * 1.3)) * 0.5
        + sin(p.x * 15.0) * sin(p.y * 15.0) * 0.3;
    }
    return (sin(p.x * 8.0 + t * 1.2) + sin(p.y * 10.0 - t * 1.5)
      + sin((p.x + p.y) * 6.0 + t) * 0.7 + sin((p.x - p.y) * 7.0 - t * 1.3) * 0.7) / 3.4;
  }
`;
