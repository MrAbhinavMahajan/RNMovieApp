export interface Account {
  name: string;
  username: string;
  avatarPath: string | null;
}

export const displayName = (account: Account): string =>
  account.name || account.username;
