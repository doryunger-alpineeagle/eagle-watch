import { ConfigResponseType } from "./types";

export const initializeTypes = (config: ConfigResponseType) => {
  const CommandTypes = config.commandTypes;
  const MessageTypes = config.messageTypes;

  return {
    CommandTypes,
    MessageTypes,
  };
};
