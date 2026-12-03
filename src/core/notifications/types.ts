export interface Notifier {
  schedule(input: {
    householdId: string;
    userIds: string[];
    at: number;
    title: string;
    body: string;
    url: `/${string}`;
  }): Promise<{ reminderId: string }>;
  cancel(householdId: string, reminderId: string): Promise<void>;
}
