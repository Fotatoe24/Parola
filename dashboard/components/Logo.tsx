// Parola wordmark (public/parola-logo*.svg, cropped from assets/brand/).
// The dark version has light lettering; the browser picks it in dark mode.
const RATIO = 1375 / 480;

export function Logo({ height = 28 }: { height?: number }) {
  return (
    <picture>
      <source srcSet="/parola-logo-dark.svg" media="(prefers-color-scheme: dark)" />
      {/* eslint-disable-next-line @next/next/no-img-element -- static SVG, no optimisation needed */}
      <img
        src="/parola-logo.svg"
        alt="Parola"
        width={Math.round(height * RATIO)}
        height={height}
        style={{ display: "block" }}
      />
    </picture>
  );
}
