export const REVIEWER_COOKIE = "adclear_reviewer_index";

export const NAMES = [
  "Omar Ahmad",
  "Cameron Ward",
  "Joe Jordan",
  "Doni Hoti",
  "Compliance Lead",
  "Brand Reviewer",
  "Marketing Lead",
  "Legal Counsel",
];

export function getReviewerAvatar(index: number): string {
  const safeIndex =
    Number.isInteger(index) && index >= 0 && index < NAMES.length ? index : 0;
  return `/avatars/user-${safeIndex}.svg`;
}
