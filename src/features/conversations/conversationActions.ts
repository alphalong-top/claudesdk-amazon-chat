export function deleteConversationLabel(deleteArtifacts: boolean): string {
  return deleteArtifacts ? "删除会话和报告文件" : "仅删除会话记录";
}
