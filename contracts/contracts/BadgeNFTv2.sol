// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import "@openzeppelin/contracts/token/common/ERC2981.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/Base64.sol";
import "@openzeppelin/contracts/utils/Strings.sol";

contract BadgeNFTv2 is ERC721, ERC721Enumerable, ERC2981, Ownable, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;
    using Strings for uint256;

    struct TierConfig {
        string name;
        string rarity;
        uint256 mintFee;
        uint256 maxSupply;
        uint256 mintedCount;
        bool active;
    }

    IERC20 public paymentToken;
    address public treasury;
    uint256 private _nextTokenId = 1;

    mapping(uint8 => TierConfig) public tiers;
    mapping(uint256 => uint8) public tokenTier;

    event TierConfigured(uint8 indexed tierId, string name, string rarity, uint256 mintFee, uint256 maxSupply, bool active);
    event BadgeMinted(address indexed minter, uint256 indexed tokenId, uint8 indexed tierId, uint256 feePaid);
    event PaymentConfigUpdated(address indexed paymentToken, address indexed treasury);

    error TierNotActive();
    error TierSoldOut();
    error ZeroAddress();

    constructor(
        address paymentToken_,
        address treasury_,
        address initialOwner,
        uint96 royaltyBps_
    ) ERC721("UGF Wallet Badge v2", "UGFB2") Ownable(initialOwner) {
        if (paymentToken_ == address(0) || treasury_ == address(0)) revert ZeroAddress();
        paymentToken = IERC20(paymentToken_);
        treasury = treasury_;
        _setDefaultRoyalty(treasury_, royaltyBps_);

        _setTier(0, "Hacker Pass", "Common", 80_000, 0, true);
        _setTier(1, "Builder Badge", "Uncommon", 250_000, 5000, true);
        _setTier(2, "Pioneer Token", "Rare", 1_000_000, 1000, true);
        _setTier(3, "Legend Edition", "Legendary", 5_000_000, 250, true);
    }

    function _setTier(uint8 tierId, string memory name_, string memory rarity_, uint256 mintFee_, uint256 maxSupply_, bool active_) internal {
        TierConfig storage t = tiers[tierId];
        t.name = name_;
        t.rarity = rarity_;
        t.mintFee = mintFee_;
        t.maxSupply = maxSupply_;
        t.active = active_;
        emit TierConfigured(tierId, name_, rarity_, mintFee_, maxSupply_, active_);
    }

    function configureTier(uint8 tierId, string calldata name_, string calldata rarity_, uint256 mintFee_, uint256 maxSupply_, bool active_) external onlyOwner {
        _setTier(tierId, name_, rarity_, mintFee_, maxSupply_, active_);
    }

    function setPaymentConfig(address paymentToken_, address treasury_) external onlyOwner {
        if (paymentToken_ == address(0) || treasury_ == address(0)) revert ZeroAddress();
        paymentToken = IERC20(paymentToken_);
        treasury = treasury_;
        emit PaymentConfigUpdated(paymentToken_, treasury_);
    }

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    function mintBadge(uint8 tierId) external nonReentrant whenNotPaused returns (uint256 tokenId) {
        TierConfig storage tier = tiers[tierId];
        if (!tier.active) revert TierNotActive();
        if (tier.maxSupply != 0 && tier.mintedCount >= tier.maxSupply) revert TierSoldOut();

        tier.mintedCount += 1;
        tokenId = _nextTokenId++;
        tokenTier[tokenId] = tierId;

        if (tier.mintFee > 0) {
            paymentToken.safeTransferFrom(msg.sender, treasury, tier.mintFee);
        }

        _safeMint(msg.sender, tokenId);
        emit BadgeMinted(msg.sender, tokenId, tierId, tier.mintFee);
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        uint8 tierId = tokenTier[tokenId];
        TierConfig memory tier = tiers[tierId];
        bytes memory json = abi.encodePacked(
            '{"name":"', tier.name, ' #', tokenId.toString(), '",',
            '"description":"Verified UGF Wallet v2 Asset with ERC-20 settlement and ERC-2981 royalties.",',
            '"image":"https://api.dicebear.com/7.x/shapes/svg?seed=ugfv2-', uint256(tierId).toString(), '-', tokenId.toString(), '",',
            '"attributes":[{"trait_type":"Tier","value":"', tier.name, '"},{"trait_type":"Rarity","value":"', tier.rarity, '"}]}'
        );
        return string(abi.encodePacked("data:application/json;base64,", Base64.encode(json)));
    }

    function _update(address to, uint256 tokenId, address auth) internal override(ERC721, ERC721Enumerable) returns (address) {
        return super._update(to, tokenId, auth);
    }

    function _increaseBalance(address account, uint128 value) internal override(ERC721, ERC721Enumerable) {
        super._increaseBalance(account, value);
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC721, ERC721Enumerable, ERC2981) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
