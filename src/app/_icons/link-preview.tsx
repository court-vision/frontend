import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import { ICON_GROUND, NEUTRAL_MARK } from "@/components/brand/mark";
import { markImage } from "./app-icon";

export const PREVIEW_SIZE = { width: 1200, height: 630 };
export const PREVIEW_ALT = "Court Vision: fantasy basketball for your ESPN league";

const GRAY = NEUTRAL_MARK.bulbAccent;

/**
 * The picture shown when a link to the site is shared (Open Graph and X): the neutral logo on charcoal with the
 * line under the name. Its faces are the files beside this one, both under the SIL Open Font License (the -OFL.txt
 * files): Chakra Petch for the wordmark, Geist (the desks' text face) for the line.
 */
export async function linkPreview() {
  const [wordmark, text] = await Promise.all([
    readFile(join(process.cwd(), "src/app/_icons/ChakraPetch-Bold.ttf")),
    readFile(join(process.cwd(), "src/app/_icons/Geist-Regular.ttf")),
  ]);
  const mark = 300;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          gap: 70,
          padding: "0 110px",
          background: ICON_GROUND,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- an ImageResponse draws plain elements */}
        <img src={markImage(NEUTRAL_MARK, mark)} width={mark} height={mark} alt="" />
        <div style={{ display: "flex", flexDirection: "column", gap: 30 }}>
          <div
            style={{
              display: "flex",
              fontFamily: "Chakra Petch",
              fontSize: 72,
              fontWeight: 700,
              letterSpacing: -0.7,
              lineHeight: 1,
              color: NEUTRAL_MARK.bulb,
            }}
          >
            COURT<span style={{ color: GRAY }}>VISION</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", fontFamily: "Geist", fontSize: 36, lineHeight: 1.4, color: GRAY }}>
            <span>Fantasy basketball for</span>
            <span>your ESPN league</span>
          </div>
        </div>
      </div>
    ),
    {
      ...PREVIEW_SIZE,
      fonts: [
        { name: "Chakra Petch", data: wordmark, weight: 700, style: "normal" },
        { name: "Geist", data: text, weight: 400, style: "normal" },
      ],
    }
  );
}
