import { PolygonLayer, TextLayer } from "@deck.gl/layers";
import type { Layer } from "@deck.gl/core";
import { getCollisionColor } from "../../utils/collisionDetection";

interface AgentAltitudeLayerProps {
  agentId: string;
  rectangleCoordinates: [number, number][];
  amslAltitude: number;
  aglAltitude: number | null;
  collisionStates: Record<string, string>;
  sizeMultiplier: number;
  textPosition: [number, number];
}

export const createAgentAltitudeBackgroundLayer = (
  props: AgentAltitudeLayerProps,
): Layer => {
  const {
    agentId,
    rectangleCoordinates,
    amslAltitude,
    aglAltitude,
    collisionStates,
  } = props;

  return new PolygonLayer({
    id: `deckgl-agent-altitude-bg-${agentId}`,
    data: [
      {
        polygon: rectangleCoordinates,
        agentId,
        amslAltitude,
        aglAltitude,
      },
    ],
    getPolygon: (d: Record<string, unknown>) => d.polygon as [number, number][],
    getFillColor: getCollisionColor(agentId, collisionStates),
    getLineColor: [0, 0, 0, 0],
    getLineWidth: 2,
    lineWidthMinPixels: 2,
    lineWidthMaxPixels: 4,
    extruded: false,
    stroked: true,
    filled: true,
    pickable: false,
    _lighting: "pbr",
    _useMeshColors: true,
  });
};

export const createAgentAltitudeTextLayer = (
  props: AgentAltitudeLayerProps,
): Layer => {
  const { agentId, textPosition, amslAltitude, aglAltitude, sizeMultiplier } =
    props;

  const altitudeText =
    aglAltitude !== null
      ? `AMSL: ${Math.max(0, Math.round(amslAltitude))}\nAGL: ${Math.max(0, Math.round(aglAltitude))}`
      : `AMSL: ${Math.max(0, Math.round(amslAltitude))}`;

  return new TextLayer({
    id: `deckgl-agent-altitude-text-${agentId}`,
    data: [
      {
        position: textPosition,
        agentId,
        text: altitudeText,
        amslAltitude,
        aglAltitude,
      },
    ],
    getPosition: (d: Record<string, unknown>) => d.position as [number, number],
    getText: (d: Record<string, unknown>) => d.text as string,
    getSize: Math.min(16, 14 * sizeMultiplier),
    getColor: [255, 255, 255, 255],
    getAngle: 0,
    textAnchor: "start",
    alignmentBaseline: "middle",
    fontFamily: "Roboto, Arial, sans-serif",
    fontWeight: "bold",
    outlineWidth: 1,
    outlineColor: [0, 0, 0, 255],
    getTextAnchor: "start",
    pickable: false,
    fontSettings: {
      sdf: true,
    },
  });
};
