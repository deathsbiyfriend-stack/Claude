export type Track = { id: number; name: string; writer: string; src: string; img: string };

/** The house playlist. Add a file to public/audio and a line here. */
export const AMBIENT_TRACKS: Track[] = [
  { id: 1, name: "Rooftops, Raining", writer: "Gotham City", src: "/audio/gotham-rain.mp3", img: "/art/boards/gotham.webp" },
  { id: 2, name: "Low Orbit", writer: "The Watchtower", src: "/audio/watchtower-orbit.mp3", img: "/art/boards/watchtower.webp" },
  { id: 3, name: "Red Line", writer: "Central City", src: "/audio/central-city-run.mp3", img: "/art/boards/central-city.webp" },
  { id: 4, name: "First Light", writer: "Themyscira", src: "/audio/themyscira-dawn.mp3", img: "/art/boards/themyscira.webp" },
];
