export const getGPSIconAndColor = (status: string) => {
  switch (status) {
    case "green":
      return {
        backgroundClass: "gps-green-bg",
        textColor: "text-green-400",
      };
    case "yellow":
      return {
        backgroundClass: "gps-yellow-bg",
        textColor: "text-yellow-400",
      };
    case "red":
      return {
        backgroundClass: "gps-red-bg",
        textColor: "text-red-400",
      };
    default:
      return {
        backgroundClass: "gps-green-bg",
        textColor: "text-gray-400",
      };
  }
};

export const getGPSReceptionText = (status: string): string => {
  switch (status) {
    case "green":
      return "GOOD";
    case "yellow":
      return "DEGRADED";
    case "red":
      return "CRITICAL";
    default:
      return "UNKNOWN";
  }
};

export const getFixTypeText = (fixType: number): string => {
  const fixTypes: Record<number, string> = {
    0: "No Fix",
    1: "No Fix",
    2: "2D",
    3: "3D",
    4: "DGPS",
    5: "RTK Float",
    6: "RTK Fixed",
  };
  return fixTypes[fixType] || "Unknown";
};

export const getVisnavStatusInfo = (
  status: string | null,
): { primary: string; secondary: string | null; color: string } => {
  if (!status || status === "stale") {
    return {
      primary: "NOT ACTIVE",
      secondary: null,
      color: "rgb(128, 128, 128)",
    };
  }
  if (status === "tracking") {
    return {
      primary: "TRACKING",
      secondary: null,
      color: "rgb(0, 255, 0)",
    };
  }
  const warningStatuses = ["unstable", "relocalization", "uninitialized"];
  if (warningStatuses.includes(status)) {
    return {
      primary: status.toUpperCase(),
      secondary: null,
      color: "rgb(255, 255, 102)",
    };
  }
  const failStatuses = ["no image", "too low", "fail"];
  if (failStatuses.includes(status)) {
    let secondaryText = status.toUpperCase();
    if (status === "no image") secondaryText = "NO IMAGE";
    if (status === "too low") secondaryText = "TOO LOW";
    return {
      primary: "FAIL",
      secondary: status === "fail" ? null : secondaryText,
      color: "rgb(255, 100, 100)",
    };
  }
  return {
    primary: "UNKNOWN",
    secondary: null,
    color: "rgb(128, 128, 128)",
  };
};
