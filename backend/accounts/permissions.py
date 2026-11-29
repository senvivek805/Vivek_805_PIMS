from rest_framework.permissions import BasePermission, SAFE_METHODS

class IsAdmin(BasePermission):
    """Sirf Superuser ya Admin allow hoga."""
    def has_permission(self, request, view):
        return bool(
            request.user and 
            request.user.is_authenticated and 
            (request.user.is_superuser or (request.user.role and request.user.role.code == 'admin'))
        )

class IsManagerOrAdmin(BasePermission):
    """Manager aur Admin allow honge."""
    def has_permission(self, request, view):
        return bool(
            request.user and 
            request.user.is_authenticated and 
            (request.user.is_superuser or (request.user.role and request.user.role.code in ['admin', 'manager']))
        )

class IsOperatorOrHigher(BasePermission):
    """Data Entry (Operator), Manager aur Admin allow honge."""
    def has_permission(self, request, view):
        return bool(
            request.user and 
            request.user.is_authenticated and 
            (request.user.is_superuser or (request.user.role and request.user.role.code in ['admin', 'manager', 'operator']))
        )

class RoleBasedPermission(BasePermission):
    """
    Global Permission (Sabhi APIs ke liye):
    - GET (Read): Sabhi logged-in users kar sakte hain.
    - POST/PUT/PATCH (Create/Edit): Operator, Manager, Admin.
    - DELETE: Sirf Admin.
    """
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
            
        if request.user.is_superuser:
            return True

        role_code = request.user.role.code if request.user.role else 'viewer'

        # 1. Read allowed for all authenticated users
        if request.method in SAFE_METHODS:
            return True
            
        # 2. Delete only for Admin
        if request.method == 'DELETE':
            return role_code == 'admin'
            
        # 3. Create/Update for Operator and above
        if request.method in ['POST', 'PUT', 'PATCH']:
            return role_code in ['admin', 'manager', 'operator']
            
        return False