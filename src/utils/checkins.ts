export const checkinCategories = [
  { value: "anxious", title: "Anxious", description: "I’m carrying a lot of uncertainty today." },
  { value: "guilty", title: "Guilty", description: "It’s hard to feel okay when others lost their jobs." },
  { value: "numb", title: "Numb", description: "I’m moving through the day, but not really feeling it." },
  { value: "angry_resentful", title: "Angry or resentful", description: "Something about work feels unfair or hard to trust." },
  { value: "holding_on_okay", title: "Holding on, okay", description: "I’m steady enough right now, even if things are complicated." },
] as const;

export type CheckinCategory = (typeof checkinCategories)[number]["value"];
