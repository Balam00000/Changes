package com.tradevault.controller;

import com.tradevault.dto.ApiResponse;
import com.tradevault.dto.DocumentReviewDTO;
import com.tradevault.entity.ExportBillDocument;
import com.tradevault.service.ExportBillDocumentService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;

import com.tradevault.entity.User;
import com.tradevault.repository.UserRepository;
import java.util.Collections;
import java.util.List;

@RestController
@RequestMapping("/documents")
@CrossOrigin(origins = "*")
public class DocumentController {

    private static final Logger logger = LoggerFactory.getLogger(DocumentController.class);

    private final ExportBillDocumentService documentService;
    private final UserRepository userRepository;

    public DocumentController(ExportBillDocumentService documentService, UserRepository userRepository) {
        this.documentService = documentService;
        this.userRepository = userRepository;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<ExportBillDocument>>> getAllDocuments(Principal principal) {
        if (principal != null) {
            User user = userRepository.findByUsername(principal.getName()).orElse(null);
            if (user != null && "CLIENT".equals(user.getRole())) {
                if (user.getCorporateClient() != null) {
                    List<ExportBillDocument> docs = documentService.getDocumentsByClientId(user.getCorporateClient().getId());
                    logger.info("Returned {} documents for CLIENT user='{}'", docs.size(), user.getUsername());
                    return ResponseEntity.ok(ApiResponse.success("Documents fetched successfully", docs));
                } else {
                    return ResponseEntity.ok(ApiResponse.success("Documents fetched successfully", Collections.emptyList()));
                }
            }
        }
        List<ExportBillDocument> allDocs = documentService.getAllDocuments();
        logger.info("Returned all {} documents for staff/admin user='{}'", allDocs.size(), principal != null ? principal.getName() : "anonymous");
        return ResponseEntity.ok(ApiResponse.success("All documents fetched successfully", allDocs));
    }

    private MediaType getMediaTypeForFileName(String fileName) {
        if (fileName == null) return MediaType.APPLICATION_OCTET_STREAM;
        String name = fileName.toLowerCase();
        if (name.endsWith(".pdf")) {
            return MediaType.APPLICATION_PDF;
        } else if (name.endsWith(".png")) {
            return MediaType.IMAGE_PNG;
        } else if (name.endsWith(".jpg") || name.endsWith(".jpeg")) {
            return MediaType.IMAGE_JPEG;
        } else if (name.endsWith(".gif")) {
            return MediaType.IMAGE_GIF;
        } else if (name.endsWith(".webp")) {
            return MediaType.parseMediaType("image/webp");
        } else if (name.endsWith(".svg")) {
            return MediaType.parseMediaType("image/svg+xml");
        } else if (name.endsWith(".txt")) {
            return MediaType.TEXT_PLAIN;
        } else if (name.endsWith(".html") || name.endsWith(".htm")) {
            return MediaType.TEXT_HTML;
        }
        return MediaType.APPLICATION_OCTET_STREAM;
    }

    @GetMapping("/{id}/view")
    public ResponseEntity<Resource> viewDocument(@PathVariable Long id, Principal principal) {
        logger.info("View document request for documentId={} by user='{}'", id, principal != null ? principal.getName() : "anonymous");
        ExportBillDocument doc = documentService.getDocumentById(id);
        Resource resource = documentService.loadDocumentAsResource(id);
        MediaType mediaType = getMediaTypeForFileName(doc.getFileName());

        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + doc.getFileName() + "\"")
                .body(resource);
    }

    @GetMapping("/{id}/download")
    public ResponseEntity<Resource> downloadDocument(@PathVariable Long id, Principal principal) {
        logger.info("Download document request for documentId={} by user='{}'", id, principal != null ? principal.getName() : "anonymous");
        ExportBillDocument doc = documentService.getDocumentById(id);
        Resource resource = documentService.loadDocumentAsResource(id);
        MediaType mediaType = getMediaTypeForFileName(doc.getFileName());

        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + doc.getFileName() + "\"")
                .body(resource);
    }

    @PutMapping("/{id}/review")
    @PreAuthorize("hasAnyRole('OPERATIONS', 'TRADE_OFFICER', 'RELATIONSHIP_MANAGER', 'ADMIN')")
    public ResponseEntity<ApiResponse<ExportBillDocument>> reviewDocument(
            @PathVariable Long id,
            @RequestBody DocumentReviewDTO reviewDTO,
            Principal principal) {
        logger.info("Document review request for documentId={} by user='{}'", id, principal.getName());
        ExportBillDocument updated = documentService.reviewDocument(id, reviewDTO, principal.getName());
        return ResponseEntity.ok(ApiResponse.success("Document review updated successfully", updated));
    }
}
