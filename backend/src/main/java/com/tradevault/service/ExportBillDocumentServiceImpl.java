package com.tradevault.service;

import com.tradevault.dto.DocumentReviewDTO;
import com.tradevault.entity.ExportBill;
import com.tradevault.entity.ExportBillDocument;
import com.tradevault.entity.enums.DocumentReviewStatus;
import com.tradevault.exception.BadRequestException;
import com.tradevault.exception.FileStorageException;
import com.tradevault.exception.ResourceNotFoundException;
import com.tradevault.repository.ExportBillDocumentRepository;
import com.tradevault.repository.ExportBillRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.File;
import java.io.IOException;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class ExportBillDocumentServiceImpl implements ExportBillDocumentService {

    private static final Logger logger = LoggerFactory.getLogger(ExportBillDocumentServiceImpl.class);

    private final ExportBillDocumentRepository documentRepository;
    private final ExportBillRepository billRepository;
    private final AuditLogService auditLogService;

    public ExportBillDocumentServiceImpl(
            ExportBillDocumentRepository documentRepository,
            ExportBillRepository billRepository,
            AuditLogService auditLogService) {
        this.documentRepository = documentRepository;
        this.billRepository = billRepository;
        this.auditLogService = auditLogService;
    }

    @Override
    @Transactional
    public ExportBillDocument uploadDocument(Long exportBillId, MultipartFile file, String documentType, String uploadedBy) {
        logger.info("Uploading document for exportBillId={}, documentType='{}', by user='{}'", exportBillId, documentType, uploadedBy);

        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Uploaded file cannot be empty");
        }

        String originalFilename = file.getOriginalFilename();
        if (originalFilename == null) {
            throw new BadRequestException("File must have a valid filename");
        }

        String lowerFilename = originalFilename.toLowerCase();
        boolean isValidExtension = lowerFilename.endsWith(".pdf") ||
                lowerFilename.endsWith(".png") ||
                lowerFilename.endsWith(".jpg") ||
                lowerFilename.endsWith(".jpeg") ||
                lowerFilename.endsWith(".gif") ||
                lowerFilename.endsWith(".webp") ||
                lowerFilename.endsWith(".svg") ||
                lowerFilename.endsWith(".bmp") ||
                lowerFilename.endsWith(".txt") ||
                lowerFilename.endsWith(".doc") ||
                lowerFilename.endsWith(".docx");

        if (!isValidExtension) {
            logger.warn("Rejected unsupported document upload attempt: filename='{}'", originalFilename);
            throw new BadRequestException("Unsupported file type. Allowed formats: PDF, PNG, JPG, JPEG, GIF, WEBP, SVG, TXT, DOC, DOCX");
        }

        ExportBill bill = billRepository.findById(exportBillId)
                .orElseThrow(() -> new ResourceNotFoundException("Export Bill not found with id: " + exportBillId));

        try {
            byte[] fileBytes = file.getBytes();

            ExportBillDocument doc = new ExportBillDocument();
            doc.setExportBill(bill);
            doc.setFileName(originalFilename);
            doc.setDocumentType(documentType != null ? documentType : "Export Supporting Document");
            doc.setUploadedBy(uploadedBy);
            doc.setUploadedDate(LocalDateTime.now());
            doc.setFileSize(file.getSize());
            doc.setFileData(fileBytes);
            doc.setFilePath("MYSQL_BLOB");
            doc.setReviewStatus(DocumentReviewStatus.PENDING);

            ExportBillDocument saved = documentRepository.save(doc);
            logger.info("Uploaded and stored document exclusively in MySQL DB (BLOB): docId={}, fileName='{}', bytes={}", saved.getId(), originalFilename, fileBytes.length);

            auditLogService.log(null, uploadedBy, "DOCUMENT_UPLOADED",
                    "Uploaded document '" + originalFilename + "' for Export Bill " + bill.getBillNumber(), null);

            return saved;
        } catch (IOException ex) {
            logger.error("Failed to store uploaded document file: {}", ex.getMessage(), ex);
            throw new FileStorageException("Could not store file. Please try again!", ex);
        }
    }

    @Override
    public List<ExportBillDocument> getDocumentsByBillId(Long exportBillId) {
        return documentRepository.findByExportBillId(exportBillId);
    }

    @Override
    public List<ExportBillDocument> getDocumentsByClientId(Long clientId) {
        return documentRepository.findByExportBillClientId(clientId);
    }

    @Override
    public List<ExportBillDocument> getAllDocuments() {
        return documentRepository.findAll();
    }

    @Override
    public ExportBillDocument getDocumentById(Long documentId) {
        return documentRepository.findById(documentId)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found with id: " + documentId));
    }

    @Override
    public Resource loadDocumentAsResource(Long documentId) {
        ExportBillDocument doc = getDocumentById(documentId);

        // 1. Primary: Load document bytes directly from MySQL DB BLOB storage
        if (doc.getFileData() != null && doc.getFileData().length > 0) {
            final String fileName = doc.getFileName();
            return new ByteArrayResource(doc.getFileData()) {
                @Override
                public String getFilename() {
                    return fileName;
                }
            };
        }

        // 2. Secondary: Load document from local disk storage if database BLOB is absent
        if (doc.getFilePath() != null && !doc.getFilePath().trim().isEmpty()) {
            try {
                Path filePath = Paths.get(doc.getFilePath()).normalize();
                Resource resource = new UrlResource(filePath.toUri());
                if (resource.exists()) {
                    return resource;
                }
            } catch (Exception ex) {
                logger.warn("Disk file fallback missing for docId={}: {}", documentId, ex.getMessage());
            }
        }

        // 3. Fallback: Generate dynamic sample PDF bytes so missing disk files/seed data render valid PDF preview
        final String fileName = doc.getFileName();
        byte[] sampleBytes = generateSamplePdfBytes(doc);
        return new ByteArrayResource(sampleBytes) {
            @Override
            public String getFilename() {
                return fileName;
            }
        };
    }

    private byte[] generateSamplePdfBytes(ExportBillDocument doc) {
        String safeTitle = (doc.getFileName() != null ? doc.getFileName() : "Document").replaceAll("[^a-zA-Z0-9 _./:-]", "");
        String safeType = (doc.getDocumentType() != null ? doc.getDocumentType() : "Trade Document").replaceAll("[^a-zA-Z0-9 _./:-]", "");
        String safeUser = (doc.getUploadedBy() != null ? doc.getUploadedBy() : "System").replaceAll("[^a-zA-Z0-9 _./:-]", "");

        // Build PDF content stream
        StringBuilder stream = new StringBuilder();
        stream.append("BT\n");
        stream.append("/F1 18 Tf\n");
        stream.append("50 740 Td\n");
        stream.append("(TradeVault - Trade Finance Document) Tj\n");
        stream.append("/F1 12 Tf\n");
        stream.append("0 -30 Td\n");
        stream.append("(File: ").append(safeTitle).append(") Tj\n");
        stream.append("0 -20 Td\n");
        stream.append("(Type: ").append(safeType).append(") Tj\n");
        stream.append("0 -20 Td\n");
        stream.append("(Uploaded By: ").append(safeUser).append(") Tj\n");
        stream.append("0 -20 Td\n");
        stream.append("(Status: Stored in database - original file preview unavailable) Tj\n");
        stream.append("ET\n");
        String streamContent = stream.toString();
        int streamLength = streamContent.getBytes(java.nio.charset.StandardCharsets.ISO_8859_1).length;

        // Build individual PDF objects
        String obj1 = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
        String obj2 = "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n";
        String obj3 = "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792]\n"
                + "   /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n";
        String obj4 = "4 0 obj\n<< /Length " + streamLength + " >>\nstream\n"
                + streamContent + "endstream\nendobj\n";
        String obj5 = "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica\n"
                + "   /Encoding /WinAnsiEncoding >>\nendobj\n";

        String header = "%PDF-1.4\n";
        int off1 = header.length();
        int off2 = off1 + obj1.length();
        int off3 = off2 + obj2.length();
        int off4 = off3 + obj3.length();
        int off5 = off4 + obj4.length();

        String xref = "xref\n0 6\n"
                + "0000000000 65535 f \n"
                + String.format("%010d 00000 n \n", off1)
                + String.format("%010d 00000 n \n", off2)
                + String.format("%010d 00000 n \n", off3)
                + String.format("%010d 00000 n \n", off4)
                + String.format("%010d 00000 n \n", off5);

        int startxref = off5 + obj5.length();
        String trailer = "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + startxref + "\n%%EOF\n";

        String fullPdf = header + obj1 + obj2 + obj3 + obj4 + obj5 + xref + trailer;
        return fullPdf.getBytes(java.nio.charset.StandardCharsets.ISO_8859_1);
    }


    @Override
    @Transactional
    public ExportBillDocument reviewDocument(Long documentId, DocumentReviewDTO reviewDTO, String reviewedBy) {
        logger.info("Reviewing document id={} by user='{}'", documentId, reviewedBy);
        ExportBillDocument doc = getDocumentById(documentId);

        if (reviewDTO.getReviewStatus() != null) {
            doc.setReviewStatus(reviewDTO.getReviewStatus());
        } else {
            doc.setReviewStatus(DocumentReviewStatus.REVIEWED);
        }

        if (reviewDTO.getInvoiceVerified() != null) doc.setInvoiceVerified(reviewDTO.getInvoiceVerified());
        if (reviewDTO.getPackingListVerified() != null) doc.setPackingListVerified(reviewDTO.getPackingListVerified());
        if (reviewDTO.getBillOfLadingVerified() != null) doc.setBillOfLadingVerified(reviewDTO.getBillOfLadingVerified());
        if (reviewDTO.getAmountVerified() != null) doc.setAmountVerified(reviewDTO.getAmountVerified());
        if (reviewDTO.getBeneficiaryVerified() != null) doc.setBeneficiaryVerified(reviewDTO.getBeneficiaryVerified());
        if (reviewDTO.getSignatureVerified() != null) doc.setSignatureVerified(reviewDTO.getSignatureVerified());
        if (reviewDTO.getRemarks() != null) doc.setRemarks(reviewDTO.getRemarks());

        ExportBillDocument saved = documentRepository.save(doc);
        logger.info("Document id={} review updated to status '{}'", saved.getId(), saved.getReviewStatus());

        auditLogService.log(null, reviewedBy, "DOCUMENT_REVIEWED",
                "Reviewed document '" + doc.getFileName() + "', status set to: " + saved.getReviewStatus(), null);

        return saved;
    }
}
