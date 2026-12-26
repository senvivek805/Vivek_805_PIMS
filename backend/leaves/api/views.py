import calendar
from datetime import datetime
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView
from django.utils import timezone

from leaves.models import LeaveType, LeaveApplication, LeaveBalance, Attendance, LeavePolicy
from leaves.services import calculate_employee_leave_balances
from accounts.permissions import RoleBasedPermission, IsManagerOrAdmin
from .serializers import (
    LeaveTypeSerializer,
    LeaveApplicationSerializer,
    LeaveBalanceSerializer,
    AttendanceSerializer,
    LeavePolicySerializer,
)


# 1. Leave Types (Dropdown ke liye)
class LeaveTypeListView(generics.ListAPIView):
    queryset = LeaveType.objects.filter(is_active=True)
    serializer_class = LeaveTypeSerializer
    permission_classes = [IsAuthenticated]


# 2. Leave Applications (List & Apply)
class LeaveApplicationListCreateView(generics.ListCreateAPIView):
    queryset = LeaveApplication.objects.all().order_by('-applied_at')
    serializer_class = LeaveApplicationSerializer
    permission_classes = [RoleBasedPermission]

    def perform_create(self, serializer):
        instance = serializer.save()
        calculate_employee_leave_balances(instance.employee_id)


# 3. Leave Balance (List) - ROLE BASED FILTERING
class LeaveBalanceListView(generics.ListAPIView):
    serializer_class = LeaveBalanceSerializer
    permission_classes = [RoleBasedPermission]

    def get_queryset(self):
        user = self.request.user
        from employees.models import Employee

        is_admin = getattr(user, 'is_superuser', False) or getattr(user, 'is_staff', False)

        if hasattr(user, 'role') and user.role:
            role_name = getattr(user.role, 'name', '')
            role_code = getattr(user.role, 'code', '')
            if role_code in ['admin', 'manager'] or role_name in ['Admin', 'Manager']:
                is_admin = True

        refresh = self.request.query_params.get('refresh')

        if is_admin:
            if refresh == 'all':
                for emp in Employee.objects.all():
                    try:
                        calculate_employee_leave_balances(emp.id)
                    except Exception:
                        pass
            return LeaveBalance.objects.all().order_by('employee__full_name', 'leave_type__name')
        else:
            employee = getattr(user, 'employee', None) or Employee.objects.filter(
                email=getattr(user, 'email', None)
            ).first()

            if employee:
                try:
                    calculate_employee_leave_balances(employee.id)
                except Exception:
                    pass
                return LeaveBalance.objects.filter(employee=employee).order_by('leave_type__name')

            return LeaveBalance.objects.none()


# 4. Attendance (List & Mark)
class AttendanceListCreateView(generics.ListCreateAPIView):
    serializer_class = AttendanceSerializer
    permission_classes = [RoleBasedPermission]

    def get_queryset(self):
        queryset = Attendance.objects.all().order_by('-date')
        employee_id = self.request.query_params.get('employee') or self.request.query_params.get('employee_id')
        month = self.request.query_params.get('month')
        year = self.request.query_params.get('year')

        # Safe check: employee param number hona chahiye
        if employee_id and str(employee_id).isdigit():
            queryset = queryset.filter(employee_id=int(employee_id))

        if month and year:
            try:
                queryset = queryset.filter(date__year=int(year), date__month=int(month))
            except (ValueError, TypeError):
                pass

        return queryset

    def perform_create(self, serializer):
        instance = serializer.save()
        calculate_employee_leave_balances(instance.employee_id)


# 5. Approve/Reject Leave Action
class ApproveRejectLeaveView(APIView):
    permission_classes = [IsManagerOrAdmin]

    def post(self, request, pk):
        try:
            leave = LeaveApplication.objects.get(pk=pk)
            action = request.data.get('action')

            if action == 'approve':
                leave.status = 'approved'
                leave.approved_by = request.user
                leave.approved_at = timezone.now()
            elif action == 'reject':
                leave.status = 'rejected'
                leave.rejection_reason = request.data.get('reason', '')
            else:
                return Response(
                    {'error': 'Invalid action. Use "approve" or "reject".'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            leave.save()
            calculate_employee_leave_balances(leave.employee_id)

            return Response({'status': 'success', 'message': f'Leave {action}d successfully'})
        except LeaveApplication.DoesNotExist:
            return Response({'error': 'Leave not found'}, status=status.HTTP_404_NOT_FOUND)


# 6. Bulk Attendance (Month-wise Save ke liye) — BULLETPROOF
class BulkAttendanceView(APIView):
    permission_classes = [RoleBasedPermission]

    def post(self, request):
        employee_id = request.data.get('employee_id')
        records = request.data.get('records', {})

        if not employee_id:
            return Response({'error': 'Employee ID required.'}, status=status.HTTP_400_BAD_REQUEST)

        from employees.models import Employee
        try:
            employee = Employee.objects.get(id=employee_id)
        except Employee.DoesNotExist:
            return Response({'error': 'Employee not found.'}, status=status.HTTP_404_NOT_FOUND)

        # Valid statuses — model ke choices se auto nikalo
        # Isse 'holiday' ya koi bhi invalid status automatically skip ho jayega
        valid_statuses = {choice[0] for choice in Attendance._meta.get_field('status').choices}

        updated_count = 0
        skipped_count = 0
        errors = []

        for date_str, status_val in records.items():
            status_clean = str(status_val).strip().lower() if status_val else ""

            # Empty / Not Marked skip
            if not status_clean:
                continue

            # Invalid status (jaise 'holiday' agar model me nahi hai) skip
            if status_clean not in valid_statuses:
                skipped_count += 1
                continue

            try:
                # Normalize date to YYYY-MM-DD
                raw = str(date_str).strip()
                parsed_date = None

                if "T" in raw:
                    parsed_date = raw.split("T")[0]
                elif len(raw) == 10 and raw[4] == "-" and raw[7] == "-":
                    # Already YYYY-MM-DD
                    parsed_date = raw
                elif len(raw) == 10 and raw[2] == "/" and raw[5] == "/":
                    # DD/MM/YYYY -> YYYY-MM-DD
                    dd, mm, yyyy = raw.split("/")
                    parsed_date = f"{yyyy}-{mm}-{dd}"
                elif len(raw) == 10 and raw[2] == "-" and raw[5] == "-":
                    # DD-MM-YYYY -> YYYY-MM-DD
                    dd, mm, yyyy = raw.split("-")
                    parsed_date = f"{yyyy}-{mm}-{dd}"
                else:
                    # Fallback using datetime
                    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y"):
                        try:
                            parsed_date = datetime.strptime(raw, fmt).strftime("%Y-%m-%d")
                            break
                        except ValueError:
                            continue

                if not parsed_date:
                    errors.append(f"{date_str}: invalid date format")
                    continue

                Attendance.objects.update_or_create(
                    employee=employee,
                    date=parsed_date,
                    defaults={'status': status_clean}
                )
                updated_count += 1

            except Exception as e:
                errors.append(f"{date_str}: {str(e)}")

        if updated_count > 0:
            try:
                calculate_employee_leave_balances(employee.id)
            except Exception as e:
                errors.append(f"balance recalc: {str(e)}")

        return Response({
            'status': 'success' if not errors else 'partial',
            'message': f'Updated {updated_count} records.',
            'updated_count': updated_count,
            'skipped_count': skipped_count,
            'errors': errors,
        })