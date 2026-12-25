// Registry of every lab, keyed by concept id.
import { physicalLabs } from "./physical.js";
import { framingLabs } from "./framing.js";
import { topologyLabs } from "./topology.js";
import { accessLabs } from "./access.js";
import { discoveryLabs } from "./discovery.js";
import { flowLabs } from "./flow.js";
import { errorLabs } from "./error.js";
import { timingLabs } from "./timing.js";
import { tunnelingLabs } from "./tunneling.js";
import { softwareLabs } from "./software.js";

export const LABS = {
  physical: physicalLabs,
  framing: framingLabs,
  topology: topologyLabs,
  access: accessLabs,
  discovery: discoveryLabs,
  flow: flowLabs,
  error: errorLabs,
  timing: timingLabs,
  tunneling: tunnelingLabs,
  software: softwareLabs,
};

export const labCount = conceptId => LABS[conceptId]?.length ?? 0;
export const findLab = (conceptId, labId) => LABS[conceptId]?.find(l => l.id === labId) ?? LABS[conceptId]?.[0];
