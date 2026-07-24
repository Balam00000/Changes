package com.tradevault.service;

import com.tradevault.dto.DocumentReviewDTO;
import com.tradevault.entity.ExportBillDocument;
import org.springframework.core.io.Resource;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

public interface ExportBillDocumentService {
    ExportBillDocument uploadDocument(Long exportBillId, MultipartFile file, String documentType, String uploadedBy);
    List<ExportBillDocument> getDocumentsByBillId(Long exportBillId);
    List<ExportBillDocument> getDocumentsByClientId(Long clientId);
    List<ExportBillDocument> getAllDocuments();
    ExportBillDocument getDocumentById(Long documentId);
    Resource loadDocumentAsResource(Long documentId);
    ExportBillDocument reviewDocument(Long documentId, DocumentReviewDTO reviewDTO, String reviewedBy);
}
