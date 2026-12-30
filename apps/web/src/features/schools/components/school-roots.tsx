/** The root on a phone that turns to the card of one school and goes on to the next one. */
export function PhoneSchoolRoot({ index, isLast }: { index: number; isLast: boolean }) {
  const isFirst = index === 0;
  return (
    <>
      {!isLast && (
        <svg
          aria-hidden="true"
          viewBox="0 0 64 100"
          // As tall as the card, which grows with a long name.
          preserveAspectRatio="none"
          className="absolute top-0 left-0 h-full w-16 fill-confirmed xl:hidden"
        >
          <path d={isFirst ? "M17 0H27L25.5 100H18.5Z" : "M18.5 0H25.5L24.5 100H19.5Z"} />
        </svg>
      )}
      <svg
        aria-hidden="true"
        width="64"
        height="50"
        viewBox="0 0 64 50"
        fill="none"
        strokeWidth={isFirst ? 7 : 5}
        className="absolute top-0 left-0 stroke-confirmed xl:hidden"
      >
        <path d="M22 0V4C22 30 36 44 64 44" />
      </svg>
    </>
  );
}

const DESKTOP_ROOTS = [
  "M640.5 4C640.5 38 622 46 590 46H214C192 46 180 58 180 92",
  "M642 4C642 60 560 40 560 92",
  "M643.5 4C643.5 38 662 46 694 46H906C928 46 940 58 940 92",
];

/** The roots on a desktop, from the end of the money path to the cards under it. */
export function DesktopSchoolRoots({ count }: { count: number }) {
  return (
    <svg
      aria-hidden="true"
      width="1120"
      height="92"
      viewBox="0 0 1120 92"
      fill="none"
      className="hidden max-w-none stroke-confirmed xl:block"
    >
      <path strokeWidth="10" d="M642 0V6" />
      <path strokeWidth="7" d={DESKTOP_ROOTS.slice(0, count).join("")} />
    </svg>
  );
}
