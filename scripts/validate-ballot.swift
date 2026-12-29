import Foundation

// Compile with apps/ios/Janark/Data/Net/{DefaultCodable,Models}.swift.
@main
struct BallotFixtures {
    static func main() throws {
        func decode(_ json: String) throws -> ProposalDto {
            try JSONDecoder().decode(ProposalDto.self, from: Data(json.utf8))
        }
        let legacy = try decode(#"{"id":"old","results":{"A":100}}"#)
        precondition(legacy.ballot == nil && legacy.results?["A"] == 100)
        let review = try decode(#"{"id":"old","ballot":{"state":"review"}}"#)
        precondition(review.ballot?.open == false)
        let json = """
        {"id":"q","voteType":"checklist","liveVotes":5,"excludedVotes":2,
         "results":{"A":80,"जल":60},"ballot":{"definitionId":"q:1","state":"open",
         "minimumSelections":1,"maximumSelections":2,
         "options":[{"id":"q:0","value":"A"},{"id":"q:1","value":"जल"}]}}
        """
        let poll = try decode(json)
        precondition(poll.ballot?.open == true && poll.excludedVotes == 2)
        precondition(poll.ballot?.options?.last?.value == "जल")
        for state in ["scheduled", "closed", "review", "unknown"] {
            let paused = try decode(json.replacingOccurrences(of: "open", with: state))
            precondition(paused.ballot?.open == false && paused.results?["जल"] == 60)
        }
        let invalid = try decode(json.replacingOccurrences(of: "Selections\":2", with: "Selections\":3"))
        precondition(invalid.ballot?.open == false)
        print("Swift ballot fixtures passed")
    }
}
