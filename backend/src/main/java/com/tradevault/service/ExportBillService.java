package com.tradevault.service;

import com.tradevault.entity.ExportBill;
import com.tradevault.entity.BillPayment;
import com.tradevault.entity.CollectionInstruction;
import com.tradevault.entity.enums.ExportBillStatus;
import com.tradevault.entity.enums.CollectionInstructionStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public interface ExportBillService {
    List<ExportBill> getAllBills();
    List<ExportBill> getBillsByClientId(Long clientId);
    List<ExportBill> getBillsByRelationshipManagerId(Long rmId);
    ExportBill getBillById(Long id);
    ExportBill createBill(ExportBill bill, Long clientId, String username);
    ExportBill updateBillStatus(Long id, ExportBillStatus status, String trackingStatus, String username);

    // Workflow actions
    ExportBill issueCollection(Long billId, String username);
    ExportBill sendToBank(Long billId, String username);

    List<CollectionInstruction> getAllInstructions();
    List<CollectionInstruction> getInstructionsByClientId(Long clientId);
    List<CollectionInstruction> getInstructionsByRelationshipManagerId(Long rmId);
    CollectionInstruction createInstruction(CollectionInstruction instruction, Long clientId, String username);
    CollectionInstruction updateInstructionStatus(Long id, CollectionInstructionStatus status, String username);

    // Payment & settlement
    BillPayment recordPayment(Long billId, BigDecimal paymentAmount, LocalDate paymentDate, String paymentReference, String username);
    List<BillPayment> getPaymentsByBillId(Long billId);

    // Overdue detection
    int markOverdueBills();
}
