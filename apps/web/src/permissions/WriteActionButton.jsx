import { usePermissions } from "./PermissionContext";

export default function WriteActionButton({ permission, ...buttonProps }) {
  const { canWriteBusiness, canDo } = usePermissions();
  if (!canWriteBusiness || (permission && !canDo(permission))) return null;
  return <button {...buttonProps} />;
}
