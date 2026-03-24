import React, { useMemo } from "react";
import PropTypes from "prop-types";
import { useSelector } from "react-redux";
import { RootState } from "../../../store";
import { getHomeDistance } from "../utils/homeDistanceHelpers";
import { AgentWithStatus } from "../utils/types";
import { checkAgentsStatus } from "../utils/agentStatusHelpers";

interface HomeDistanceCellProps {
  agentId: string;
  agentType: string;
}

const HomeDistanceCell: React.FC<HomeDistanceCellProps> = React.memo(
  ({ agentId, agentType }) => {
    const globalPosition = useSelector((state: RootState) => {
      const agent = state.swarmData.agentsData[agentId];
      if (agent && typeof agent === "object" && !Array.isArray(agent)) {
        const agentObj = agent as Record<string, unknown>;
        return agentObj.global_position;
      }
      return undefined;
    });
    const homePosition = useSelector((state: RootState) => {
      const agent = state.swarmData.agentsData[agentId];
      if (agent && typeof agent === "object" && !Array.isArray(agent)) {
        const agentObj = agent as Record<string, unknown>;
        return agentObj.home_position;
      }
      return undefined;
    });
    const activeAgents = useSelector(
      (state: RootState) => state.swarmData.activeNodes,
    );

    const distance = useMemo(() => {
      const isActive =
        checkAgentsStatus(agentId, activeAgents, agentType, false) === "ACTIVE";
      const agent = {
        global_position: globalPosition,
        home_position: homePosition,
        name: agentId,
        _isActive: isActive,
      } as AgentWithStatus;

      return getHomeDistance(agent);
    }, [globalPosition, homePosition, agentId, activeAgents, agentType]);

    return (
      <div className="font-roboto text-textPrimary text-[12px] pl-[8px] mt-[3px] flex items-center">
        {distance}
      </div>
    );
  },
);

HomeDistanceCell.displayName = "HomeDistanceCell";
HomeDistanceCell.propTypes = {
  agentId: PropTypes.string.isRequired,
  agentType: PropTypes.string.isRequired,
};

export default HomeDistanceCell;
