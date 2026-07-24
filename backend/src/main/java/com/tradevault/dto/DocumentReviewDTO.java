package com.tradevault.dto;

import com.tradevault.entity.enums.DocumentReviewStatus;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class DocumentReviewDTO {
    private DocumentReviewStatus reviewStatus;
    private Boolean invoiceVerified;
    private Boolean packingListVerified;
    private Boolean billOfLadingVerified;
    private Boolean amountVerified;
    private Boolean beneficiaryVerified;
    private Boolean signatureVerified;
    private String remarks;
}
