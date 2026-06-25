export const conversationActionLabels = {
  rename: "重命名",
  archive: "归档",
  delete: "删除",
} as const;

export const conversationActionIcons = {
  rename: "Pencil",
  archive: "Archive",
  delete: "Trash2",
} as const;

export function deleteConversationLabel(deleteArtifacts: boolean): string {
  return deleteArtifacts ? "删除会话和报告文件" : "仅删除会话记录";
}
