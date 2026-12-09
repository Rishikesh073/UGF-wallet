// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/interfaces/IERC2981.sol";
import "@openzeppelin/contracts/utils/introspection/IERC165.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract AuctionEscrow is EIP712, Ownable, Pausable, ReentrancyGuard, IERC721Receiver {
    using SafeERC20 for IERC20;

    bytes32 public constant BID_TYPEHASH = keccak256(
        "Bid(uint256 auctionId,address bidder,address paymentToken,uint256 amount,uint256 nonce,uint256 deadline)"
    );

    uint256 public constant MAX_PROTOCOL_FEE_BPS = 1000; // 10%
    uint256 public constant MAX_COMBINED_FEE_BPS = 5000; // 50%

    struct Auction {
        address seller;
        address nftContract;
        uint256 tokenId;
        address paymentToken;
        uint256 reservePrice;
        uint256 minIncrement;
        uint256 endTime;
        bool settled;
        bool cancelled;
    }

    struct Bid {
        uint256 auctionId;
        address bidder;
        address paymentToken;
        uint256 amount;
        uint256 nonce;
        uint256 deadline;
    }

    uint256 public nextAuctionId = 1;
    uint256 public protocolFeeBps;
    address public feeRecipient;

    mapping(uint256 => Auction) public auctions;
    mapping(address => mapping(uint256 => bool)) public usedNonces;
    mapping(address => uint256) public minValidNonce;

    event AuctionCreated(uint256 indexed auctionId, address indexed seller, address indexed nftContract, uint256 tokenId, address paymentToken, uint256 reservePrice, uint256 endTime);
    event AuctionCancelled(uint256 indexed auctionId, address indexed seller);
    event AuctionSettled(uint256 indexed auctionId, address indexed seller, address indexed winner, uint256 grossAmount, uint256 protocolFee, uint256 royaltyAmount);
    event NonceInvalidated(address indexed bidder, uint256 nonce);
    event MinValidNonceUpdated(address indexed bidder, uint256 newMinNonce);
    event FeeConfigUpdated(uint256 feeBps, address indexed recipient);

    error ZeroAddress();
    error InvalidDuration();
    error InvalidPrice();
    error FeeTooHigh();
    error AuctionNotFound();
    error AuctionAlreadyFinalized();
    error AuctionStillActive();
    error Unauthorized();
    error InvalidPaymentToken();
    error BidBelowReserve();
    error BidExpired();
    error NonceAlreadyUsed();
    error NonceBelowMinimum();
    error InvalidBidSignature();

    constructor(address initialOwner, address feeRecipient_, uint256 protocolFeeBps_)
        EIP712("UGF Auction Escrow", "2")
        Ownable(initialOwner)
    {
        if (feeRecipient_ == address(0)) revert ZeroAddress();
        if (protocolFeeBps_ > MAX_PROTOCOL_FEE_BPS) revert FeeTooHigh();
        feeRecipient = feeRecipient_;
        protocolFeeBps = protocolFeeBps_;
    }

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    function setFeeConfig(uint256 newFeeBps, address newRecipient) external onlyOwner {
        if (newRecipient == address(0)) revert ZeroAddress();
        if (newFeeBps > MAX_PROTOCOL_FEE_BPS) revert FeeTooHigh();
        protocolFeeBps = newFeeBps;
        feeRecipient = newRecipient;
        emit FeeConfigUpdated(newFeeBps, newRecipient);
    }

    function createAuction(
        address nftContract,
        uint256 tokenId,
        address paymentToken,
        uint256 reservePrice,
        uint256 minIncrement,
        uint256 durationSeconds
    ) external nonReentrant whenNotPaused returns (uint256 auctionId) {
        if (nftContract == address(0) || paymentToken == address(0)) revert ZeroAddress();
        if (reservePrice == 0) revert InvalidPrice();
        if (durationSeconds < 60 || durationSeconds > 30 days) revert InvalidDuration();

        auctionId = nextAuctionId++;
        uint256 endTime = block.timestamp + durationSeconds;

        auctions[auctionId] = Auction({
            seller: msg.sender,
            nftContract: nftContract,
            tokenId: tokenId,
            paymentToken: paymentToken,
            reservePrice: reservePrice,
            minIncrement: minIncrement == 0 ? 1 : minIncrement,
            endTime: endTime,
            settled: false,
            cancelled: false
        });

        IERC721(nftContract).safeTransferFrom(msg.sender, address(this), tokenId);
        emit AuctionCreated(auctionId, msg.sender, nftContract, tokenId, paymentToken, reservePrice, endTime);
    }

    function cancelAuction(uint256 auctionId) external nonReentrant {
        Auction storage auction = auctions[auctionId];
        if (auction.seller == address(0)) revert AuctionNotFound();
        if (auction.settled || auction.cancelled) revert AuctionAlreadyFinalized();
        if (msg.sender != auction.seller && msg.sender != owner()) revert Unauthorized();

        auction.cancelled = true;
        IERC721(auction.nftContract).safeTransferFrom(address(this), auction.seller, auction.tokenId);
        emit AuctionCancelled(auctionId, auction.seller);
    }

    function invalidateNonce(uint256 nonce) external {
        usedNonces[msg.sender][nonce] = true;
        emit NonceInvalidated(msg.sender, nonce);
    }

    function invalidateAllPriorNonces(uint256 newMinNonce) external {
        if (newMinNonce <= minValidNonce[msg.sender]) revert InvalidPrice();
        minValidNonce[msg.sender] = newMinNonce;
        emit MinValidNonceUpdated(msg.sender, newMinNonce);
    }

    function hashBid(Bid calldata bid) public view returns (bytes32) {
        return _hashTypedDataV4(
            keccak256(abi.encode(BID_TYPEHASH, bid.auctionId, bid.bidder, bid.paymentToken, bid.amount, bid.nonce, bid.deadline))
        );
    }

    function settleAuction(uint256 auctionId, Bid calldata bid, bytes calldata signature) external nonReentrant whenNotPaused {
        Auction storage auction = auctions[auctionId];
        if (auction.seller == address(0)) revert AuctionNotFound();
        if (auction.settled || auction.cancelled) revert AuctionAlreadyFinalized();
        if (block.timestamp < auction.endTime && msg.sender != auction.seller) revert AuctionStillActive();
        if (bid.auctionId != auctionId) revert AuctionNotFound();
        if (bid.bidder == address(0)) revert ZeroAddress();
        if (bid.paymentToken != auction.paymentToken) revert InvalidPaymentToken();
        if (bid.amount < auction.reservePrice) revert BidBelowReserve();
        if (block.timestamp > bid.deadline) revert BidExpired();
        if (usedNonces[bid.bidder][bid.nonce]) revert NonceAlreadyUsed();
        if (bid.nonce < minValidNonce[bid.bidder]) revert NonceBelowMinimum();

        if (ECDSA.recover(hashBid(bid), signature) != bid.bidder) revert InvalidBidSignature();

        usedNonces[bid.bidder][bid.nonce] = true;
        auction.settled = true;

        uint256 protocolFee = (bid.amount * protocolFeeBps) / 10000;
        (address royaltyRecipient, uint256 royaltyAmount) = _resolveRoyalty(auction.nftContract, auction.tokenId, bid.amount, protocolFee);
        uint256 sellerProceeds = bid.amount - protocolFee - royaltyAmount;
        IERC20 token = IERC20(auction.paymentToken);

        if (protocolFee > 0) token.safeTransferFrom(bid.bidder, feeRecipient, protocolFee);
        if (royaltyAmount > 0 && royaltyRecipient != address(0)) token.safeTransferFrom(bid.bidder, royaltyRecipient, royaltyAmount);
        token.safeTransferFrom(bid.bidder, auction.seller, sellerProceeds);
        IERC721(auction.nftContract).safeTransferFrom(address(this), bid.bidder, auction.tokenId);

        emit AuctionSettled(auctionId, auction.seller, bid.bidder, bid.amount, protocolFee, royaltyAmount);
    }

    function _resolveRoyalty(address nftContract, uint256 tokenId, uint256 salePrice, uint256 protocolFee)
        internal
        view
        returns (address recipient, uint256 amount)
    {
        if (IERC165(nftContract).supportsInterface(type(IERC2981).interfaceId)) {
            try IERC2981(nftContract).royaltyInfo(tokenId, salePrice) returns (address rRecipient, uint256 rAmount) {
                if (rRecipient != address(0) && protocolFee + rAmount <= (salePrice * MAX_COMBINED_FEE_BPS) / 10000) {
                    return (rRecipient, rAmount);
                }
            } catch {
                return (address(0), 0);
            }
        }
        return (address(0), 0);
    }

    function onERC721Received(address, address, uint256, bytes calldata) external pure override returns (bytes4) {
        return IERC721Receiver.onERC721Received.selector;
    }
}
