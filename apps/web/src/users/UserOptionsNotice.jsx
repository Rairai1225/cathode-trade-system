export default function UserOptionsNotice({ canManageUsers, error, loading }) {
  if (loading) return <div className="section-state">正在加载用户选项</div>;
  if (error) return <div className="section-error">用户选项暂时无法加载：{error}</div>;
  if (!canManageUsers) {
    return <div className="section-note">人员选项来自当前登录用户及本页已加载记录，不代表完整用户目录。</div>;
  }
  return null;
}
