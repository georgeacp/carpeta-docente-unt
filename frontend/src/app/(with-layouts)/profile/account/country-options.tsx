export interface CountryOption {
  value: string;
  label: string;
}

export const COUNTRY_OPTIONS: CountryOption[] = [
  { value: "pe", label: "Perú" },
  { value: "ar", label: "Argentina" },
  { value: "bo", label: "Bolivia" },
  { value: "br", label: "Brasil" },
  { value: "cl", label: "Chile" },
  { value: "co", label: "Colombia" },
  { value: "ec", label: "Ecuador" },
  { value: "es", label: "España" },
  { value: "us", label: "Estados Unidos" },
  { value: "mx", label: "México" },
];

export function CountryFlag({ code }: { code: string }) {
  switch (code) {
    case "pe":
      return (
        <svg viewBox="0 0 20 20" className="size-5 shrink-0 rounded-full" aria-hidden="true">
          <clipPath id="flag-pe">
            <circle cx="10" cy="10" r="10" />
          </clipPath>
          <g clipPath="url(#flag-pe)">
            <rect x="0" y="0" width="6.67" height="20" fill="#D91023" />
            <rect x="6.67" y="0" width="6.67" height="20" fill="#FFFFFF" />
            <rect x="13.34" y="0" width="6.66" height="20" fill="#D91023" />
          </g>
        </svg>
      );
    case "ar":
      return (
        <svg viewBox="0 0 20 20" className="size-5 shrink-0 rounded-full" aria-hidden="true">
          <clipPath id="flag-ar">
            <circle cx="10" cy="10" r="10" />
          </clipPath>
          <g clipPath="url(#flag-ar)">
            <rect x="0" y="0" width="20" height="6.67" fill="#74ACDF" />
            <rect x="0" y="6.67" width="20" height="6.66" fill="#FFFFFF" />
            <rect x="0" y="13.33" width="20" height="6.67" fill="#74ACDF" />
            <circle cx="10" cy="10" r="2" fill="#F6B40E" />
          </g>
        </svg>
      );
    case "bo":
      return (
        <svg viewBox="0 0 20 20" className="size-5 shrink-0 rounded-full" aria-hidden="true">
          <clipPath id="flag-bo">
            <circle cx="10" cy="10" r="10" />
          </clipPath>
          <g clipPath="url(#flag-bo)">
            <rect x="0" y="0" width="20" height="6.67" fill="#D52B1E" />
            <rect x="0" y="6.67" width="20" height="6.66" fill="#F9E300" />
            <rect x="0" y="13.33" width="20" height="6.67" fill="#007934" />
          </g>
        </svg>
      );
    case "br":
      return (
        <svg viewBox="0 0 20 20" className="size-5 shrink-0 rounded-full" aria-hidden="true">
          <clipPath id="flag-br">
            <circle cx="10" cy="10" r="10" />
          </clipPath>
          <g clipPath="url(#flag-br)">
            <rect x="0" y="0" width="20" height="20" fill="#009B3A" />
            <polygon points="10,2.5 17.5,10 10,17.5 2.5,10" fill="#FEDF00" />
            <circle cx="10" cy="10" r="3.2" fill="#002776" />
          </g>
        </svg>
      );
    case "cl":
      return (
        <svg viewBox="0 0 20 20" className="size-5 shrink-0 rounded-full" aria-hidden="true">
          <clipPath id="flag-cl">
            <circle cx="10" cy="10" r="10" />
          </clipPath>
          <g clipPath="url(#flag-cl)">
            <rect x="0" y="0" width="20" height="10" fill="#FFFFFF" />
            <rect x="0" y="10" width="20" height="10" fill="#D52B1E" />
            <rect x="0" y="0" width="9" height="10" fill="#0039A6" />
            <circle cx="4.5" cy="5" r="1.6" fill="#FFFFFF" />
          </g>
        </svg>
      );
    case "co":
      return (
        <svg viewBox="0 0 20 20" className="size-5 shrink-0 rounded-full" aria-hidden="true">
          <clipPath id="flag-co">
            <circle cx="10" cy="10" r="10" />
          </clipPath>
          <g clipPath="url(#flag-co)">
            <rect x="0" y="0" width="20" height="10" fill="#FCD116" />
            <rect x="0" y="10" width="20" height="5" fill="#003893" />
            <rect x="0" y="15" width="20" height="5" fill="#CE1126" />
          </g>
        </svg>
      );
    case "ec":
      return (
        <svg viewBox="0 0 20 20" className="size-5 shrink-0 rounded-full" aria-hidden="true">
          <clipPath id="flag-ec">
            <circle cx="10" cy="10" r="10" />
          </clipPath>
          <g clipPath="url(#flag-ec)">
            <rect x="0" y="0" width="20" height="10" fill="#FFD100" />
            <rect x="0" y="10" width="20" height="5" fill="#034EA2" />
            <rect x="0" y="15" width="20" height="5" fill="#ED1C24" />
          </g>
        </svg>
      );
    case "es":
      return (
        <svg viewBox="0 0 20 20" className="size-5 shrink-0 rounded-full" aria-hidden="true">
          <clipPath id="flag-es">
            <circle cx="10" cy="10" r="10" />
          </clipPath>
          <g clipPath="url(#flag-es)">
            <rect x="0" y="0" width="20" height="5" fill="#AA151B" />
            <rect x="0" y="5" width="20" height="10" fill="#F1BF00" />
            <rect x="0" y="15" width="20" height="5" fill="#AA151B" />
          </g>
        </svg>
      );
    case "mx":
      return (
        <svg viewBox="0 0 20 20" className="size-5 shrink-0 rounded-full" aria-hidden="true">
          <clipPath id="flag-mx">
            <circle cx="10" cy="10" r="10" />
          </clipPath>
          <g clipPath="url(#flag-mx)">
            <rect x="0" y="0" width="6.67" height="20" fill="#006847" />
            <rect x="6.67" y="0" width="6.67" height="20" fill="#FFFFFF" />
            <rect x="13.34" y="0" width="6.66" height="20" fill="#CE1126" />
            <circle cx="10" cy="10" r="1.7" fill="#8C6239" />
          </g>
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 20 20" className="size-5 shrink-0 rounded-full" aria-hidden="true">
          <clipPath id="flag-us">
            <circle cx="10" cy="10" r="10" />
          </clipPath>
          <g clipPath="url(#flag-us)">
            <rect x="0" y="0" width="20" height="20" fill="#FFFFFF" />
            <rect x="0" y="0" width="20" height="2.8" fill="#B22234" />
            <rect x="0" y="5.6" width="20" height="2.8" fill="#B22234" />
            <rect x="0" y="11.2" width="20" height="2.8" fill="#B22234" />
            <rect x="0" y="16.8" width="20" height="3.2" fill="#B22234" />
            <rect x="0" y="0" width="10" height="11" fill="#3C3B6E" />
          </g>
        </svg>
      );
  }
}
