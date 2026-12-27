from django.db.models import Sum, F, DecimalField, ExpressionWrapper
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response
from django.shortcuts import get_object_or_404

from funds.models import FundReceipt, BudgetCategory, BudgetHead, FundBreakup
from projects.models import Project, ProjectSanctionedHead
from bills.models import BillEntry

from .serializers import (
    FundReceiptListSerializer,
    FundReceiptDetailSerializer,
    FundReceiptCreateUpdateSerializer,
    FundBreakupListSerializer,
    FundBreakupCreateSerializer,
    BudgetCategorySerializer,
    BudgetHeadSerializer,
)


# ============================================
# HELPER — Total Amount Expression (New + CF)
# ============================================

def _total_amount_expr():
    return ExpressionWrapper(
        F('amount_received') + F('carry_forward_amount'),
        output_field=DecimalField(max_digits=15, decimal_places=2)
    )


# ============================================
# BUDGET CATEGORIES
# ============================================

@api_view(['GET'])
def budget_category_list(request):
    categories = BudgetCategory.objects.filter(is_deleted=False).order_by('order')
    serializer = BudgetCategorySerializer(categories, many=True)
    return Response(serializer.data)


# ============================================
# BUDGET HEADS — GET + POST
# ============================================

@api_view(['GET', 'POST'])
def budget_head_list(request):
    if request.method == 'GET':
        category_id = request.query_params.get('category')
        heads = BudgetHead.objects.filter(is_deleted=False, is_active=True)
        if category_id:
            heads = heads.filter(category_id=category_id)
        heads = heads.select_related('category').order_by('category__order', 'order')

        serializer = BudgetHeadSerializer(heads, many=True)
        return Response(serializer.data)

    elif request.method == 'POST':
        data = request.data.copy()

        if not data.get('category') and data.get('category_code'):
            try:
                cat = BudgetCategory.objects.get(
                    code=data['category_code'], is_deleted=False
                )
                data['category'] = cat.id
            except BudgetCategory.DoesNotExist:
                return Response(
                    {'category_code': 'Invalid category code.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        serializer = BudgetHeadSerializer(data=data)
        if serializer.is_valid():
            head = serializer.save()
            if request.user.is_authenticated:
                head.created_by = request.user
                head.save()
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


# ============================================
# FUND RECEIPTS — LIST + CREATE
# ============================================

@api_view(['GET', 'POST'])
def fund_receipt_list_create(request):
    if request.method == 'GET':
        project_id = request.query_params.get('project')
        fy = request.query_params.get('financial_year')
        fund_type = request.query_params.get('fund_type')
        search = request.query_params.get('search')

        receipts = FundReceipt.objects.filter(is_deleted=False).select_related('project')

        if project_id:
            receipts = receipts.filter(project_id=project_id)
        if fy:
            receipts = receipts.filter(financial_year=fy)
        if fund_type:
            receipts = receipts.filter(fund_type=fund_type)
        if search:
            receipts = receipts.filter(
                receipt_reference_no__icontains=search
            ) | receipts.filter(
                project__project_code__icontains=search
            ) | receipts.filter(
                project__project_name__icontains=search
            )

        receipts = receipts.order_by('-receipt_date', '-created_at')

        total = receipts.aggregate(total=Sum(_total_amount_expr()))['total'] or 0

        serializer = FundReceiptListSerializer(receipts, many=True)
        return Response({
            'count': receipts.count(),
            'total_amount': float(total),
            'results': serializer.data,
        })

    elif request.method == 'POST':
        serializer = FundReceiptCreateUpdateSerializer(data=request.data)
        if serializer.is_valid():
            receipt = serializer.save()
            if request.user.is_authenticated:
                receipt.created_by = request.user
                receipt.save()
            return Response(
                FundReceiptDetailSerializer(receipt).data,
                status=status.HTTP_201_CREATED
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


# ============================================
# FUND RECEIPT — DETAIL
# ============================================

@api_view(['GET', 'PUT', 'PATCH', 'DELETE'])
def fund_receipt_detail(request, pk):
    receipt = get_object_or_404(FundReceipt, pk=pk, is_deleted=False)

    if request.method == 'GET':
        serializer = FundReceiptDetailSerializer(receipt)
        return Response(serializer.data)

    elif request.method in ['PUT', 'PATCH']:
        partial = request.method == 'PATCH'
        serializer = FundReceiptCreateUpdateSerializer(
            receipt, data=request.data, partial=partial
        )
        if serializer.is_valid():
            updated = serializer.save()
            if request.user.is_authenticated:
                updated.updated_by = request.user
                updated.save()
            return Response(FundReceiptDetailSerializer(updated).data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    elif request.method == 'DELETE':
        if receipt.breakups.filter(is_deleted=False).exists():
            return Response(
                {'detail': 'Pehle saare breakups delete karo.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        receipt.soft_delete(user=request.user if request.user.is_authenticated else None)
        return Response({'message': 'Fund receipt delete ho gaya.'})


# ============================================
# FUND RECEIPT — STATS
# ============================================

@api_view(['GET'])
def fund_receipt_stats(request):
    receipts = FundReceipt.objects.filter(is_deleted=False)

    total_amount = receipts.aggregate(total=Sum(_total_amount_expr()))['total'] or 0

    fy_wise = list(
        receipts.values('financial_year')
        .annotate(total=Sum(_total_amount_expr()))
        .order_by('-financial_year')
    )
    type_wise = list(
        receipts.values('fund_type')
        .annotate(total=Sum(_total_amount_expr()))
        .order_by('-total')
    )

    return Response({
        'total_receipts': receipts.count(),
        'total_amount': float(total_amount),
        'fy_wise': [
            {'financial_year': item['financial_year'], 'total': float(item['total'] or 0)}
            for item in fy_wise
        ],
        'type_wise': [
            {'fund_type': item['fund_type'], 'total': float(item['total'] or 0)}
            for item in type_wise
        ],
    })


# ============================================
# FUND RECEIPTS — BY PROJECT
# ============================================

@api_view(['GET'])
def fund_receipts_by_project(request, project_id):
    project = get_object_or_404(Project, pk=project_id)
    receipts = FundReceipt.objects.filter(
        project=project, is_deleted=False
    ).order_by('-receipt_date')

    total = receipts.aggregate(total=Sum(_total_amount_expr()))['total'] or 0

    serializer = FundReceiptListSerializer(receipts, many=True)
    return Response({
        'project': {
            'id': project.id,
            'project_code': project.project_code,
            'project_name': project.project_name,
        },
        'count': receipts.count(),
        'total_amount': float(total),
        'results': serializer.data,
    })


# ============================================
# FUND BREAKUPS — LIST + CREATE
# ============================================

@api_view(['GET', 'POST'])
def fund_breakup_list_create(request):
    if request.method == 'GET':
        receipt_id = request.query_params.get('fund_receipt')
        breakups = FundBreakup.objects.filter(is_deleted=False)
        if receipt_id:
            breakups = breakups.filter(fund_receipt_id=receipt_id)
        breakups = breakups.select_related('category', 'budget_head', 'fund_receipt')
        breakups = breakups.order_by('category__order', 'budget_head__order', 'id')

        serializer = FundBreakupListSerializer(breakups, many=True)
        return Response({
            'count': breakups.count(),
            'results': serializer.data,
        })

    elif request.method == 'POST':
        serializer = FundBreakupCreateSerializer(data=request.data)
        if serializer.is_valid():
            breakup = serializer.save()
            breakup.category = breakup.budget_head.category
            if request.user.is_authenticated:
                breakup.created_by = request.user
            breakup.save()

            return Response(
                FundBreakupListSerializer(breakup).data,
                status=status.HTTP_201_CREATED
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


# ============================================
# FUND BREAKUP — DETAIL
# ============================================

@api_view(['GET', 'PATCH', 'DELETE'])
def fund_breakup_detail(request, pk):
    breakup = get_object_or_404(FundBreakup, pk=pk, is_deleted=False)

    if request.method == 'GET':
        return Response(FundBreakupListSerializer(breakup).data)

    elif request.method == 'PATCH':
        serializer = FundBreakupCreateSerializer(
            breakup, data=request.data, partial=True
        )
        if serializer.is_valid():
            updated = serializer.save()
            if request.user.is_authenticated:
                updated.updated_by = request.user
                updated.save()
            return Response(FundBreakupListSerializer(updated).data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    elif request.method == 'DELETE':
        breakup.soft_delete(user=request.user if request.user.is_authenticated else None)
        return Response({'message': 'Breakup delete ho gaya.'})


# ============================================
# FUND BREAKUP — BULK SAVE
# ============================================

@api_view(['POST'])
def fund_breakup_bulk_save(request, receipt_id):
    receipt = get_object_or_404(FundReceipt, pk=receipt_id, is_deleted=False)

    breakups_data = request.data.get('breakups', [])

    total_new = sum(float(b.get('amount', 0)) for b in breakups_data)

    receipt_total = float(receipt.amount_received or 0) + float(
        receipt.carry_forward_amount or 0
    )

    if total_new > receipt_total:
        return Response(
            {
                'detail': f'Total breakup receipt amount se zyada hai. '
                          f'Receipt: ₹{receipt_total:,.2f}, '
                          f'Aapka total: ₹{total_new:,.2f}'
            },
            status=status.HTTP_400_BAD_REQUEST
        )

    receipt.breakups.filter(is_deleted=False).update(is_deleted=True)

    created = []
    for item in breakups_data:
        budget_head = get_object_or_404(BudgetHead, pk=item['budget_head'])

        previous_spent = FundBreakup.objects.filter(
            fund_receipt=receipt,
            budget_head=budget_head,
            is_deleted=True,
        ).aggregate(total=Sum('spent_amount'))['total'] or 0

        breakup = FundBreakup.objects.create(
            fund_receipt=receipt,
            category=budget_head.category,
            budget_head=budget_head,
            amount=item['amount'],
            spent_amount=previous_spent,
            remarks=item.get('remarks', ''),
            created_by=request.user if request.user.is_authenticated else None,
        )
        created.append(breakup)

    return Response({
        'message': f'{len(created)} breakups save ho gaye.',
        'total': total_new,
        'receipt_total': receipt_total,
        'remaining': receipt_total - total_new,
        'results': FundBreakupListSerializer(created, many=True).data,
    })


# ============================================
# BUDGET OVERVIEW — Final (Ratio-based allocation)
# ============================================

@api_view(['GET'])
def budget_overview(request):
    fy = request.query_params.get('fy')
    project_id = request.query_params.get('project')

    receipts = FundReceipt.objects.filter(is_deleted=False)

    if fy:
        receipts = receipts.filter(financial_year=fy)
    if project_id:
        receipts = receipts.filter(project_id=project_id)

    # FY-wise summary
    fy_wise = []
    fy_wise_new_cf = []
    all_fys = (
        FundReceipt.objects.filter(is_deleted=False)
        .values_list('financial_year', flat=True)
        .distinct()
        .order_by('-financial_year')
    )

    for fy_item in all_fys:
        fy_receipts = receipts.filter(financial_year=fy_item)
        if not fy_receipts.exists():
            continue

        received = fy_receipts.aggregate(
            total=Sum(_total_amount_expr())
        )['total'] or 0

        fy_new = fy_receipts.aggregate(
            total=Sum('amount_received')
        )['total'] or 0
        fy_cf = fy_receipts.aggregate(
            total=Sum('carry_forward_amount')
        )['total'] or 0

        breakups = FundBreakup.objects.filter(
            fund_receipt__in=fy_receipts,
            is_deleted=False,
        )

        allocated = breakups.aggregate(total=Sum('amount'))['total'] or 0
        spent = breakups.aggregate(total=Sum('spent_amount'))['total'] or 0

        fy_wise.append({
            'fy': fy_item,
            'received': float(received),
            'allocated': float(allocated),
            'spent': float(spent),
            'balance': float(allocated) - float(spent),
        })

        fy_wise_new_cf.append({
            'fy': fy_item,
            'new_received': float(fy_new),
            'carry_forward': float(fy_cf),
            'total_received': float(fy_new) + float(fy_cf),
        })

    # Head-wise summary
    head_wise = []
    budget_heads = BudgetHead.objects.filter(is_deleted=False).order_by(
        'category__order', 'order'
    )

    for head in budget_heads:
        breakups = FundBreakup.objects.filter(
            budget_head=head,
            fund_receipt__in=receipts,
            is_deleted=False,
        )

        if not breakups.exists():
            continue

        allocated = breakups.aggregate(total=Sum('amount'))['total'] or 0
        spent = breakups.aggregate(total=Sum('spent_amount'))['total'] or 0

        head_wise.append({
            'head_id': head.id,
            'head_name': head.name,
            'head_code': head.code,
            'category_name': head.category.name,
            'category_code': head.category.code,
            'allocated': float(allocated),
            'spent': float(spent),
            'balance': float(allocated) - float(spent),
            'utilization_percentage': round(
                (float(spent) / float(allocated) * 100) if allocated else 0, 2
            ),
        })

    # Project-wise summary — ratio-based allocation
    project_wise = []
    project_ids = (
        receipts.order_by()
        .values_list('project_id', flat=True)
        .distinct()
    )

    for pid in project_ids:
        if not pid:
            continue
        proj_receipts = receipts.filter(project_id=pid)
        proj = proj_receipts.first().project

        proj_new = proj_receipts.aggregate(
            total=Sum('amount_received')
        )['total'] or 0
        proj_cf = proj_receipts.aggregate(
            total=Sum('carry_forward_amount')
        )['total'] or 0

        received = proj_new

        allocated = 0
        spent = 0

        for r in proj_receipts:
            r_new = float(r.amount_received or 0)
            r_cf = float(r.carry_forward_amount or 0)
            r_total = r_new + r_cf

            if r_total == 0:
                continue

            r_breakups = FundBreakup.objects.filter(
                fund_receipt=r,
                is_deleted=False,
            )
            b_sum = r_breakups.aggregate(total=Sum('amount'))['total'] or 0
            b_spent = r_breakups.aggregate(total=Sum('spent_amount'))['total'] or 0

            if r.fund_type == 'carry_forward' and r_cf > 0:
                new_ratio = r_new / r_total
                allocated += float(b_sum) * new_ratio
                spent += float(b_spent) * new_ratio
            else:
                allocated += float(b_sum)
                spent += float(b_spent)

        allocated = round(allocated, 2)
        spent = round(spent, 2)

        project_wise.append({
            'project_id': pid,
            'project_code': proj.project_code if proj else '—',
            'project_name': proj.project_name if proj else '—',
            'received': float(received),
            'new_received': float(proj_new),
            'carry_forward': float(proj_cf),
            'allocated': float(allocated),
            'spent': float(spent),
            'balance': float(allocated) - float(spent),
        })

    # Totals
    total_new_received = receipts.aggregate(
        total=Sum('amount_received')
    )['total'] or 0

    total_carry_forward = receipts.aggregate(
        total=Sum('carry_forward_amount')
    )['total'] or 0

    total_received = total_new_received

    total_allocated = 0
    total_spent = 0

    for receipt in receipts:
        r_new = float(receipt.amount_received or 0)
        r_cf = float(receipt.carry_forward_amount or 0)
        r_total = r_new + r_cf

        if r_total == 0:
            continue

        receipt_breakups = FundBreakup.objects.filter(
            fund_receipt=receipt,
            is_deleted=False,
        )
        breakup_sum = receipt_breakups.aggregate(total=Sum('amount'))['total'] or 0
        breakup_spent = receipt_breakups.aggregate(total=Sum('spent_amount'))['total'] or 0

        if receipt.fund_type == 'carry_forward' and r_cf > 0:
            new_ratio = r_new / r_total
            total_allocated += float(breakup_sum) * new_ratio
            total_spent += float(breakup_spent) * new_ratio
        else:
            total_allocated += float(breakup_sum)
            total_spent += float(breakup_spent)

    total_allocated = round(total_allocated, 2)
    total_spent = round(total_spent, 2)

    return Response({
        'summary': {
            'total_received': float(total_received),
            'total_new_received': float(total_new_received),
            'total_carry_forward': float(total_carry_forward),
            'total_allocated': float(total_allocated),
            'total_spent': float(total_spent),
            'total_balance': float(total_allocated) - float(total_spent),
        },
        'fy_wise': fy_wise,
        'fy_wise_new_cf': fy_wise_new_cf,
        'head_wise': head_wise,
        'project_wise': project_wise,
        'available_fys': list(all_fys),
    })


# ============================================
# UC DATA API — Dynamic FY-wise (UPDATED)
# ============================================

@api_view(['GET'])
def project_uc_data(request, project_id):
    """
    GET /api/projects/<project_id>/uc-data/?financial_year=2026-27

    Returns dynamic FY-wise UC data with:
      C = received_during_year (selected FY's new amounts, head-wise)
      D = carry_forward (selected FY's CF, head-wise)
      E = total_fund = C + D
      F,G,H... = fy_data (expenditure per FY, head-wise)
      K = total_expenditure (sum of all FYs)
      L = balance = E - (selected FY's expenditure)
    """
    try:
        project = Project.objects.get(id=project_id, is_deleted=False)
    except Project.DoesNotExist:
        return Response({'error': 'Project not found'}, status=404)

    # Selected FY (optional — default latest)
    selected_fy = request.query_params.get('financial_year', '')

    # All FYs for this project (sorted)
    all_fys = list(
        FundReceipt.objects.filter(project=project, is_deleted=False)
        .order_by()
        .values_list('financial_year', flat=True)
        .distinct()
        .order_by('financial_year')
    )

    if not selected_fy and all_fys:
        selected_fy = all_fys[-1]

    # Sanctioned heads
    sanctioned_heads = ProjectSanctionedHead.objects.filter(
        project=project, is_deleted=False
    )
    sanctioned_map = {
        sh.budget_head_id: float(sh.sanctioned_amount)
        for sh in sanctioned_heads
    }

    # All breakups
    breakups = FundBreakup.objects.filter(
        fund_receipt__project=project,
        is_deleted=False
    ).select_related('budget_head', 'budget_head__category', 'fund_receipt')

    head_ids = set(sanctioned_map.keys())
    for b in breakups:
        if b.budget_head:
            head_ids.add(b.budget_head_id)

    heads_dict = {}

    for head_id in head_ids:
        try:
            head = BudgetHead.objects.get(id=head_id)
        except BudgetHead.DoesNotExist:
            continue

        head_name_lower = head.name.lower()
        is_non_recurring = (
            'equipment' in head_name_lower or 'machinery' in head_name_lower
        )
        category = 'Non-Recurring' if is_non_recurring else 'Recurring'

        heads_dict[head_id] = {
            'head_id': head.id,
            'head_name': head.name,
            'head_code': head.code,
            'category': category,
            'total_sanctioned': sanctioned_map.get(head_id, 0.0),
            'fys': {fy: {'allocated': 0, 'spent': 0} for fy in all_fys},
            'received_during_year': 0,
            'carry_forward': 0,
        }

    # Populate head-wise allocated per FY
    for b in breakups:
        if not b.budget_head:
            continue
        head_id = b.budget_head_id
        if head_id not in heads_dict:
            continue

        fy = b.fund_receipt.financial_year
        if fy in heads_dict[head_id]['fys']:
            heads_dict[head_id]['fys'][fy]['allocated'] += float(b.amount)

    # Populate C (received_during_year) & D (carry_forward) for selected FY
    selected_fy_receipts = FundReceipt.objects.filter(
        project=project,
        financial_year=selected_fy,
        is_deleted=False,
    )

    for receipt in selected_fy_receipts:
        r_breakups = FundBreakup.objects.filter(
            fund_receipt=receipt,
            is_deleted=False,
        ).select_related('budget_head')

        r_new = float(receipt.amount_received or 0)
        r_cf = float(receipt.carry_forward_amount or 0)
        r_total = r_new + r_cf

        for b in r_breakups:
            if not b.budget_head:
                continue
            head_id = b.budget_head_id
            if head_id not in heads_dict:
                continue

            b_amount = float(b.amount or 0)

            if receipt.fund_type == 'carry_forward' and r_cf > 0 and r_total > 0:
                # Ratio split — CF portion vs New portion
                cf_ratio = r_cf / r_total
                new_ratio = r_new / r_total
                heads_dict[head_id]['carry_forward'] += b_amount * cf_ratio
                heads_dict[head_id]['received_during_year'] += b_amount * new_ratio
            else:
                heads_dict[head_id]['received_during_year'] += b_amount

    # Populate spent per FY from BillEntry
    bills = BillEntry.objects.filter(
        project=project,
        status__in=['approved', 'paid'],
        is_deleted=False,
        budget_head__isnull=False,
    )

    for bill in bills:
        head_id = bill.budget_head_id
        if head_id in heads_dict:
            year = bill.bill_date.year
            month = bill.bill_date.month
            fy_start = year if month >= 4 else year - 1
            fy_str = f"{fy_start}-{str(fy_start + 1)[-2:]}"

            if fy_str in heads_dict[head_id]['fys']:
                gross = (
                    float(bill.bill_amount)
                    + float(bill.cgst_amount)
                    + float(bill.sgst_amount)
                    + float(bill.igst_amount)
                    + float(bill.other_charges)
                )
                heads_dict[head_id]['fys'][fy_str]['spent'] += gross

    # Fallback total_sanctioned
    for head_id, data in heads_dict.items():
        if data['total_sanctioned'] == 0:
            total_alloc = sum(fy['allocated'] for fy in data['fys'].values())
            data['total_sanctioned'] = total_alloc

    # Format response
    result_heads = []
    for head_id, data in heads_dict.items():
        fy_data = []
        for fy in all_fys:
            fy_info = data['fys'].get(fy, {'allocated': 0, 'spent': 0})
            fy_data.append({
                'fy': fy,
                'allocated': fy_info['allocated'],
                'spent': fy_info['spent'],
                'balance': fy_info['allocated'] - fy_info['spent'],
            })

        # K = total expenditure across all FYs
        total_expenditure = sum(fy['spent'] for fy in fy_data)

        # Selected FY expenditure (for L)
        selected_fy_info = next(
            (fy for fy in fy_data if fy['fy'] == selected_fy),
            {'spent': 0},
        )
        current_year_exp = selected_fy_info.get('spent', 0)

        # C, D, E
        received_during = data['received_during_year']
        cf = data['carry_forward']
        total_fund = received_during + cf

        # L = E - selected FY expenditure
        balance = total_fund - current_year_exp

        result_heads.append({
            'head_id': head_id,
            'head_name': data['head_name'],
            'head_code': data.get('head_code', ''),
            'category': data['category'],
            'total_sanctioned': data['total_sanctioned'],
            'total_allocated': sum(fy['allocated'] for fy in fy_data),  # ✅ ADDED
            'received_during_year': received_during,
            'carry_forward': cf,
            'total_fund': total_fund,
            'fy_data': fy_data,
            'total_expenditure': total_expenditure,
            'balance': balance,
        })

    result_heads.sort(
        key=lambda x: (0 if 'Non-Recurring' in x['category'] else 1, x['head_name'])
    )

    return Response({
        'project': {
            'id': project.id,
            'code': project.project_code,
            'name': project.project_name,
            'pi': (
                project.project_pis.first().name
                if hasattr(project, 'project_pis') and project.project_pis.exists()
                else (
                    project.pis.first().name
                    if hasattr(project, 'pis') and project.pis.exists()
                    else "N/A"
                )
            ),
            'agency': project.agency.name if project.agency else "N/A",
            'total_sanctioned_amount': float(project.total_sanctioned_amount or 0),
        },
        'selected_fy': selected_fy,
        'fys': all_fys,
        'heads': result_heads,
    })


# ============================================
# CARRY FORWARD BALANCE — Auto-Calculate
# ============================================

@api_view(['GET'])
def carry_forward_balance(request):
    project_id = request.query_params.get('project')
    source_fy = request.query_params.get('source_financial_year')

    if not project_id or not source_fy:
        return Response(
            {'detail': 'project aur source_financial_year dono query params zaroori hain.'},
            status=status.HTTP_400_BAD_REQUEST
        )

    receipts = FundReceipt.objects.filter(
        project_id=project_id,
        financial_year=source_fy,
        is_deleted=False,
    )

    total_received = receipts.aggregate(
        total=Sum(_total_amount_expr())
    )['total'] or 0

    breakups_qs = FundBreakup.objects.filter(
        fund_receipt__project_id=project_id,
        fund_receipt__financial_year=source_fy,
        fund_receipt__is_deleted=False,
        is_deleted=False,
    ).select_related('budget_head', 'budget_head__category')

    total_spent = breakups_qs.aggregate(
        total=Sum('spent_amount')
    )['total'] or 0

    already_carried = FundReceipt.objects.filter(
        project_id=project_id,
        fund_type='carry_forward',
        source_financial_year=source_fy,
        is_deleted=False,
    ).aggregate(total=Sum(_total_amount_expr()))['total'] or 0

    unspent = float(total_received) - float(total_spent)
    available = unspent - float(already_carried)

    head_wise = []
    for b in breakups_qs:
        head_wise.append({
            'budget_head': b.budget_head_id,
            'budget_head_name': b.budget_head.name,
            'budget_head_code': b.budget_head.code,
            'category_name': b.budget_head.category.name,
            'category_code': b.budget_head.category.code,
            'allocated': float(b.amount or 0),
            'spent': float(b.spent_amount or 0),
            'balance': float(b.amount or 0) - float(b.spent_amount or 0),
        })

    return Response({
        'project': int(project_id),
        'source_financial_year': source_fy,
        'total_received': float(total_received),
        'total_spent': float(total_spent),
        'unspent_balance': unspent,
        'already_carried_forward': float(already_carried),
        'available_to_carry_forward': max(available, 0.0),
        'head_wise': head_wise,
    })